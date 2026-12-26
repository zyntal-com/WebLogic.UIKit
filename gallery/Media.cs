using CL.WebLogic.Results;
using CL.WebLogic.Routing;
using CL.WebLogic.Routing.Services;
using Microsoft.AspNetCore.Http;

namespace Gallery;

/// <summary>What the media page needs from a server: sounds made here, subtitles, chapters and a place for recordings.</summary>
public static class Media
{
    private const int Rate = 22050;
    private const int RecordingBytes = 4 * 1024 * 1024;

    /// <summary>The gallery allows the microphone on this one page only; the rest of the site keeps it switched off.</summary>
    public const string Permissions = "camera=(), microphone=(self), geolocation=(), payment=(), usb=()";

    private static readonly (string Name, int[] Notes, double Beat)[] Tunes =
    [
        ("Morning tide", [0, 4, 7, 12, 7, 4, 2, 5, 9, 14, 9, 5, 4, 7, 11, 16, 11, 7, 12, 7, 4, 0], 0.34),
        ("Night ferry", [-3, 0, 4, 9, 4, 0, -5, -1, 2, 7, 2, -1, -7, -3, 0, 5, 0, -3, -5, -1, 2, -3], 0.42),
        ("Gull dance", [7, 7, 12, 7, 16, 14, 12, 9, 9, 14, 9, 17, 16, 14, 11, 12, 16, 19, 24, 19, 16, 12], 0.22)
    ];

    /// <summary>Adds the media page's addresses.</summary>
    public static void Map(WebContributionBuilder builder)
    {
        builder.MapApi("/media/tune/{number}", (r, _) => ValueTask.FromResult<WebResult>(
            int.TryParse(r.GetRouteValue("number")?.Replace(".wav", "", StringComparison.Ordinal), out var n) && n >= 1 && n <= Tunes.Length
                ? WebResult.File(new MemoryStream(Wave(Tunes[n - 1].Notes, Tunes[n - 1].Beat)), "audio/wav")
                : WebResult.Problem(404))).AllowAnonymous();
        Text("/media/film-en.vtt", Cues("A harbour, drawn by the kit's own tools.", "The boat sets out past the lighthouse.", "Evening: the lamp is lit."));
        Text("/media/film-da.vtt", Cues("En havn, tegnet af sættets eget værktøj.", "Båden sejler ud forbi fyret.", "Aften: lampen er tændt."));
        Text("/media/film-chapters.vtt", "WEBVTT\n\n00:00.000 --> 00:06.000\nThe harbour\n\n00:06.000 --> 00:12.000\nSetting out\n\n00:12.000 --> 00:18.000\nEvening\n");
        builder.MapApi("/media/recording", async (r, ct) =>
        {
            var file = (await r.ReadFormAsync(ct)).Files.GetFile("memo");
            if (file is not { Length: > 0 and < RecordingBytes })
                return WebResult.Problem(400, "That recording is empty or too large.");
            // The name and the type are only what the browser says: the first bytes tell what it is.
            var head = new byte[12];
            await using var stream = file.OpenReadStream();
            var read = await stream.ReadAtLeastAsync(head, head.Length, throwOnEndOfStream: false, ct);
            return read == head.Length && IsSound(head) ? WebResult.NoContent() : WebResult.Problem(400, "That is not a sound recording.");
        }, "POST").AllowAnonymous().WithBodyLimit(RecordingBytes + 65536);

        void Text(string path, string content) => builder.MapApi(path, (_, _) => ValueTask.FromResult<WebResult>(
            WebResult.Bytes(System.Text.Encoding.UTF8.GetBytes(content), "text/vtt; charset=utf-8"))).AllowAnonymous();
    }

    /// <summary>WebM, Ogg or MP4: what browsers record.</summary>
    private static bool IsSound(ReadOnlySpan<byte> head) =>
        head.StartsWith((ReadOnlySpan<byte>)[0x1A, 0x45, 0xDF, 0xA3]) || head.StartsWith("OggS"u8) || head[4..8].SequenceEqual("ftyp"u8);

    private static string Cues(string first, string second, string third) =>
        $"WEBVTT\n\n00:01.000 --> 00:05.000\n{first}\n\n00:07.000 --> 00:11.000\n{second}\n\n00:13.000 --> 00:17.000\n{third}\n";

    /// <summary>A small tune as a WAV file: soft sine notes with an overtone, mono, 16 bits.</summary>
    private static byte[] Wave(int[] notes, double beat)
    {
        var per = (int)(Rate * beat);
        var samples = per * notes.Length + Rate / 2;
        var bytes = new MemoryStream(44 + samples * 2);
        using var w = new BinaryWriter(bytes);
        w.Write("RIFF"u8); w.Write(36 + samples * 2); w.Write("WAVEfmt "u8);
        w.Write(16); w.Write((short)1); w.Write((short)1); w.Write(Rate); w.Write(Rate * 2); w.Write((short)2); w.Write((short)16);
        w.Write("data"u8); w.Write(samples * 2);
        for (var i = 0; i < samples; i++)
        {
            double value = 0;
            // Each note rings on into the next ones.
            for (var n = Math.Max(0, i / per - 3); n <= Math.Min(notes.Length - 1, i / per); n++)
            {
                var t = (i - n * per) / (double)Rate;
                var hz = 330 * Math.Pow(2, notes[n] / 12.0);
                var loud = Math.Min(1, t * 80) * Math.Exp(-t * 4.2) * (n % 4 == 0 ? 1 : 0.7);
                value += loud * (Math.Sin(2 * Math.PI * hz * t) + 0.25 * Math.Sin(4 * Math.PI * hz * t));
            }
            w.Write((short)Math.Clamp(value * 9000, short.MinValue, short.MaxValue));
        }
        w.Flush();
        return bytes.ToArray();
    }
}
