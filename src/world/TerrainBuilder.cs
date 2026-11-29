using Godot;
using System;
using System.Collections.Generic;

namespace SehariSebelum;

/// <summary>
/// Builds the world's height field and surface types on a 2 m grid, then serves heights,
/// surface queries, chunk meshes, collision height maps and the world-map image.
/// C# because it touches ~600k samples at load; gameplay code in GDScript calls it.
/// </summary>
[GlobalClass]
public partial class TerrainBuilder : RefCounted
{
    /// <summary>Half the world's width in metres: the world spans [-Half, Half] on x and z.</summary>
    public const float Half = 768f;
    /// <summary>Grid spacing in metres.</summary>
    public const float Cell = 2f;
    /// <summary>Samples per side.</summary>
    public const int N = 769;
    /// <summary>Water surface height.</summary>
    public const float WaterLevel = 0f;

    /// <summary>Surface type ids, shared with GDScript (world_gen.gd SURF_*).</summary>
    public enum Surf { Grass = 0, Dirt = 1, Sand = 2, Mud = 3, Rock = 4, Asphalt = 5, Farm = 6, Forest = 7, Snow = 8, Concrete = 9, Gravel = 10 }

    private float[] _h = Array.Empty<float>();
    private byte[] _s = Array.Empty<byte>();
    private FastNoiseLite _hills = new(), _detail = new(), _patch = new(), _forest = new();

    private struct Flat { public float X0, Z0, X1, Z1, H, Blend; public byte Surf; }
    private struct Road { public Vector2 A, B; public float YA, YB, HalfW; public byte Surf; }
    private readonly List<Flat> _flats = new();
    private readonly List<Road> _roads = new();
    private Vector2 _swampC = new(450, 430);
    private float _swampR = 190;
    private Rect2 _farm = new(-560, 300, 300, 240);
    private Vector2 _forestC = new(-450, -380);

    /// <summary>Seeds the noise. Call before adding flats and roads.</summary>
    public void Setup(int seed)
    {
        _hills.Seed = seed; _hills.NoiseType = FastNoiseLite.NoiseTypeEnum.Simplex; _hills.Frequency = 0.0022f;
        _hills.FractalType = FastNoiseLite.FractalTypeEnum.Fbm; _hills.FractalOctaves = 4;
        _detail.Seed = seed + 7; _detail.NoiseType = FastNoiseLite.NoiseTypeEnum.Simplex; _detail.Frequency = 0.03f;
        _patch.Seed = seed + 13; _patch.NoiseType = FastNoiseLite.NoiseTypeEnum.Cellular; _patch.Frequency = 0.012f;
        _forest.Seed = seed + 21; _forest.NoiseType = FastNoiseLite.NoiseTypeEnum.Simplex; _forest.Frequency = 0.006f;
        _forest.FractalType = FastNoiseLite.FractalTypeEnum.Fbm; _forest.FractalOctaves = 3;
        _flats.Clear(); _roads.Clear();
    }

    /// <summary>A flat area (town, city, farm, lab plateau) at height h, blending out over blend metres.</summary>
    public void AddFlat(float x0, float z0, float x1, float z1, float h, float blend, int surf)
    {
        _flats.Add(new Flat { X0 = x0, Z0 = z0, X1 = x1, Z1 = z1, H = h, Blend = blend, Surf = (byte)surf });
    }

    /// <summary>A road segment from (x0,z0) at height y0 to (x1,z1) at y1, halfWidth metres each side.</summary>
    public void AddRoad(float x0, float z0, float y0, float x1, float z1, float y1, float halfWidth, int surf)
    {
        _roads.Add(new Road { A = new Vector2(x0, z0), B = new Vector2(x1, z1), YA = y0, YB = y1, HalfW = halfWidth, Surf = (byte)surf });
    }

    /// <summary>The river's centre line z at a given x.</summary>
    public static float RiverZ(float x) => 190f + 32f * Mathf.Sin(x / 130f) + 12f * Mathf.Sin(x / 47f);

    private static float Smooth(float a, float b, float x)
    {
        float t = Mathf.Clamp((x - a) / (b - a), 0f, 1f);
        return t * t * (3f - 2f * t);
    }

    private static float RectDist(float x, float z, float x0, float z0, float x1, float z1)
    {
        float dx = Mathf.Max(Mathf.Max(x0 - x, 0f), x - x1), dz = Mathf.Max(Mathf.Max(z0 - z, 0f), z - z1);
        return Mathf.Sqrt(dx * dx + dz * dz);
    }

    private static float SegDist(Vector2 p, Vector2 a, Vector2 b, out float t)
    {
        Vector2 ab = b - a; float l2 = ab.LengthSquared();
        t = l2 > 0 ? Mathf.Clamp((p - a).Dot(ab) / l2, 0f, 1f) : 0f;
        return p.DistanceTo(a + ab * t);
    }

    private float BaseHeight(float x, float z)
    {
        float h = 4f + _hills.GetNoise2D(x, z) * 26f + _detail.GetNoise2D(x, z) * 0.9f;
        float edge = Mathf.Max(Mathf.Abs(x), Mathf.Abs(z));
        h += Smooth(560f, 760f, edge) * 70f;
        // the wooded north-west rises into hills
        h += Mathf.Max(0f, 1f - new Vector2(x, z).DistanceTo(_forestC) / 360f) * 14f;
        // the swamp sinks to the water with scattered pools
        float sd = new Vector2(x, z).DistanceTo(_swampC);
        if (sd < _swampR + 80f)
        {
            float k = 1f - Smooth(_swampR - 40f, _swampR + 80f, sd);
            float swamp = 0.35f + _detail.GetNoise2D(x * 0.6f, z * 0.6f) * 0.9f - Smooth(0.25f, 0.6f, _patch.GetNoise2D(x, z) + 0.5f) * 1.1f;
            h = Mathf.Lerp(h, swamp, k);
        }
        return h;
    }

    /// <summary>Computes every sample: base terrain, flats, roads, the river, then surfaces.</summary>
    public void Build()
    {
        _h = new float[N * N]; _s = new byte[N * N];
        for (int j = 0; j < N; j++)
        for (int i = 0; i < N; i++)
        {
            float x = -Half + i * Cell, z = -Half + j * Cell;
            float h = BaseHeight(x, z);
            byte surf = (byte)Surf.Grass;
            foreach (var f in _flats)
            {
                float d = RectDist(x, z, f.X0, f.Z0, f.X1, f.Z1);
                if (d < f.Blend) { h = Mathf.Lerp(f.H, h, Smooth(0f, f.Blend, d)); if (d <= 0.01f && f.Surf != 255) surf = f.Surf; }
            }
            var p = new Vector2(x, z);
            foreach (var r in _roads)
            {
                float d = SegDist(p, r.A, r.B, out float t);
                float blend = r.HalfW + 9f;
                if (d < blend)
                {
                    float ry = Mathf.Lerp(r.YA, r.YB, t);
                    h = Mathf.Lerp(ry, h, Smooth(r.HalfW + 0.5f, blend, d));
                    if (d < r.HalfW) surf = r.Surf; else if (d < r.HalfW + 1.5f && surf == (byte)Surf.Grass) surf = (byte)Surf.Gravel;
                }
            }
            float rd = Mathf.Abs(z - RiverZ(x));
            h = Mathf.Min(h, Mathf.Lerp(-3.2f, h, Smooth(7f, 22f, rd)));
            _h[j * N + i] = h;
            _s[j * N + i] = surf;
        }
        // natural surfaces where nothing was painted
        for (int j = 0; j < N; j++)
        for (int i = 0; i < N; i++)
        {
            int k = j * N + i; if (_s[k] != (byte)Surf.Grass) continue;
            float x = -Half + i * Cell, z = -Half + j * Cell, h = _h[k];
            float slope = Slope(i, j);
            byte s = (byte)Surf.Grass;
            if (h < WaterLevel + 0.6f) s = new Vector2(x, z).DistanceTo(_swampC) < _swampR + 60 ? (byte)Surf.Mud : (byte)Surf.Sand;
            else if (h > 52f) s = (byte)Surf.Snow;
            else if (slope > 0.75f) s = (byte)Surf.Rock;
            else if (new Vector2(x, z).DistanceTo(_swampC) < _swampR) s = (byte)Surf.Mud;
            else if (_farm.HasPoint(new Vector2(x, z)) && (Mathf.PosMod(Mathf.Floor((x + 1000f) / 36f) + Mathf.Floor((z + 1000f) / 30f), 3f) < 2f)) s = (byte)Surf.Farm;
            else if (ForestDensity(x, z) > 0.55f) s = (byte)Surf.Forest;
            else if (_patch.GetNoise2D(x * 2f, z * 2f) > 0.55f) s = (byte)Surf.Dirt;
            _s[k] = s;
        }
    }

    private float Slope(int i, int j)
    {
        int i0 = Math.Max(0, i - 1), i1 = Math.Min(N - 1, i + 1), j0 = Math.Max(0, j - 1), j1 = Math.Min(N - 1, j + 1);
        float dx = (_h[j * N + i1] - _h[j * N + i0]) / ((i1 - i0) * Cell);
        float dz = (_h[j1 * N + i] - _h[j0 * N + i]) / ((j1 - j0) * Cell);
        return Mathf.Sqrt(dx * dx + dz * dz);
    }

    /// <summary>0..1 how wooded a spot is: dense in the north-west, thin elsewhere, none on built land.</summary>
    public float ForestDensity(float x, float z)
    {
        float n = _forest.GetNoise2D(x, z) * 0.5f + 0.5f;
        float nw = Mathf.Max(0f, 1f - new Vector2(x, z).DistanceTo(_forestC) / 420f);
        return Mathf.Clamp(n * 0.75f + nw * 0.65f - 0.15f, 0f, 1f);
    }

    /// <summary>Bilinear height at a world point.</summary>
    public float Height(float x, float z)
    {
        float fx = Mathf.Clamp((x + Half) / Cell, 0f, N - 1.001f), fz = Mathf.Clamp((z + Half) / Cell, 0f, N - 1.001f);
        int ix = (int)fx, iz = (int)fz; float tx = fx - ix, tz = fz - iz;
        float a = _h[iz * N + ix], b = _h[iz * N + ix + 1], c = _h[(iz + 1) * N + ix], d = _h[(iz + 1) * N + ix + 1];
        return Mathf.Lerp(Mathf.Lerp(a, b, tx), Mathf.Lerp(c, d, tx), tz);
    }

    /// <summary>Surface type id at a world point (nearest sample).</summary>
    public int Surface(float x, float z)
    {
        int ix = Mathf.Clamp(Mathf.RoundToInt((x + Half) / Cell), 0, N - 1), iz = Mathf.Clamp(Mathf.RoundToInt((z + Half) / Cell), 0, N - 1);
        return _s[iz * N + ix];
    }

    private static readonly Color[] SurfColor =
    {
        new(0.36f, 0.48f, 0.21f), new(0.48f, 0.39f, 0.27f), new(0.76f, 0.70f, 0.52f), new(0.30f, 0.27f, 0.18f),
        new(0.47f, 0.46f, 0.43f), new(0.20f, 0.20f, 0.21f), new(0.46f, 0.36f, 0.20f), new(0.25f, 0.33f, 0.16f),
        new(0.90f, 0.92f, 0.95f), new(0.55f, 0.54f, 0.51f), new(0.52f, 0.49f, 0.44f),
    };

    private Color ColorAt(int i, int j)
    {
        int k = j * N + i; float x = -Half + i * Cell, z = -Half + j * Cell;
        Color c = SurfColor[_s[k]];
        float v = _detail.GetNoise2D(x * 3f, z * 3f) * 0.06f + _patch.GetNoise2D(x, z) * 0.04f;
        if (_s[k] == (byte)Surf.Grass) c = c.Lerp(new Color(0.52f, 0.55f, 0.26f), Mathf.Clamp(_forest.GetNoise2D(x * 3f, z * 3f) + 0.3f, 0f, 1f) * 0.5f);
        if (_s[k] == (byte)Surf.Farm && ((int)Mathf.Floor(x / 1.5f) & 1) == 0) c = c.Darkened(0.18f);
        if (_h[k] < WaterLevel - 0.2f) c = c.Darkened(Mathf.Clamp(-_h[k] / 4f, 0f, 0.6f));
        return new Color(c.R + v, c.G + v, c.B + v);
    }

    /// <summary>A 64 m chunk's render mesh: 33x33 shared vertices, smooth normals, surface colours.</summary>
    public ArrayMesh ChunkMesh(int cx, int cz)
    {
        const int Q = 32; int i0 = cx * Q, j0 = cz * Q;
        var verts = new Vector3[(Q + 1) * (Q + 1)]; var norms = new Vector3[verts.Length]; var cols = new Color[verts.Length];
        var uvs = new Vector2[verts.Length];
        for (int b = 0; b <= Q; b++)
        for (int a = 0; a <= Q; a++)
        {
            int i = Math.Min(N - 1, i0 + a), j = Math.Min(N - 1, j0 + b);
            float x = -Half + i * Cell, z = -Half + j * Cell;
            int idx = b * (Q + 1) + a;
            verts[idx] = new Vector3(x, _h[j * N + i], z);
            int il = Math.Max(0, i - 1), ir = Math.Min(N - 1, i + 1), jd = Math.Max(0, j - 1), ju = Math.Min(N - 1, j + 1);
            norms[idx] = new Vector3(_h[j * N + il] - _h[j * N + ir], 2f * Cell, _h[jd * N + i] - _h[ju * N + i]).Normalized();
            cols[idx] = ColorAt(i, j);
            uvs[idx] = new Vector2(x, z) * 0.25f;
        }
        var ind = new int[Q * Q * 6]; int n = 0;
        for (int b = 0; b < Q; b++)
        for (int a = 0; a < Q; a++)
        {
            int p = b * (Q + 1) + a;
            ind[n++] = p; ind[n++] = p + 1; ind[n++] = p + Q + 1;
            ind[n++] = p + 1; ind[n++] = p + Q + 2; ind[n++] = p + Q + 1;
        }
        var arr = new Godot.Collections.Array(); arr.Resize((int)Mesh.ArrayType.Max);
        arr[(int)Mesh.ArrayType.Vertex] = verts; arr[(int)Mesh.ArrayType.Normal] = norms;
        arr[(int)Mesh.ArrayType.Color] = cols; arr[(int)Mesh.ArrayType.TexUV] = uvs; arr[(int)Mesh.ArrayType.Index] = ind;
        var mesh = new ArrayMesh();
        mesh.AddSurfaceFromArrays(Mesh.PrimitiveType.Triangles, arr);
        return mesh;
    }

    /// <summary>Heights for a HeightMapShape3D covering a 64 m chunk at 1 m spacing (65 x 65).</summary>
    public float[] CollisionHeights(int cx, int cz)
    {
        const int R = 65; var d = new float[R * R];
        float x0 = -Half + cx * 64f, z0 = -Half + cz * 64f;
        for (int b = 0; b < R; b++)
        for (int a = 0; a < R; a++) d[b * R + a] = Height(x0 + a, z0 + b);
        return d;
    }

    /// <summary>The world map as an image, size x size pixels, north up.</summary>
    public Image MapImage(int size)
    {
        var img = Image.CreateEmpty(size, size, false, Image.Format.Rgb8);
        for (int py = 0; py < size; py++)
        for (int px = 0; px < size; px++)
        {
            float x = -Half + (px + 0.5f) / size * Half * 2f, z = -Half + (py + 0.5f) / size * Half * 2f;
            int i = Mathf.Clamp(Mathf.RoundToInt((x + Half) / Cell), 0, N - 1), j = Mathf.Clamp(Mathf.RoundToInt((z + Half) / Cell), 0, N - 1);
            float h = _h[j * N + i];
            Color c = h < WaterLevel ? new Color(0.16f, 0.30f, 0.38f) : SurfColor[_s[j * N + i]];
            if (h >= WaterLevel)
            {
                float shade = (h - Height(x - 3f, z - 3f)) * 0.08f;
                c = c.Lightened(Mathf.Clamp(shade, 0f, 0.4f)).Darkened(Mathf.Clamp(-shade, 0f, 0.4f));
            }
            img.SetPixel(px, py, c);
        }
        return img;
    }
}
