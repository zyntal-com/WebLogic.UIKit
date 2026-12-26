using System.ComponentModel.DataAnnotations;
using CL.WebLogic.Forms.Attributes;
using CL.WebLogic.Forms.Models;
using CL.WebLogic.Forms.Services;
using CL.WebLogic.Results;
using CL.WebLogic.Routing;
using CL.WebLogic.Routing.Services;
using CL.WebLogic.Runtime.Models;
using CL.WebLogic.Runtime.Services;

namespace Gallery;

/// <summary>An address alone: forgotten password, first step of signing in, "tell me when".</summary>
[WebForm(Id = "screen-address", AntiBot = false)]
public sealed class ScreenAddressForm
{
    [Required, EmailAddress, StringLength(200)]
    public string? Email { get; set; }
}

/// <summary>Signing in.</summary>
[WebForm(Id = "screen-sign-in", AntiBot = false)]
public sealed class ScreenSignInForm
{
    [Required, EmailAddress, StringLength(200)]
    public string? Email { get; set; }

    [Required, StringLength(200), DataType(DataType.Password)]
    public string? Password { get; set; }

    public bool Remember { get; set; }
}

/// <summary>A new account.</summary>
[WebForm(Id = "screen-register", AntiBot = false)]
public sealed class ScreenRegisterForm
{
    [Required, StringLength(120)]
    public string? Name { get; set; }

    [Required, EmailAddress, StringLength(200)]
    public string? Email { get; set; }

    [Required, StringLength(200, MinimumLength = 10), DataType(DataType.Password)]
    public string? Password { get; set; }

    [Range(typeof(bool), "true", "true", ErrorMessage = "The terms have to be accepted.")]
    public bool Terms { get; set; }
}

/// <summary>A new password, written twice.</summary>
[WebForm(Id = "screen-new-password", AntiBot = false)]
public sealed class ScreenNewPasswordForm
{
    [Required, StringLength(200, MinimumLength = 10), DataType(DataType.Password)]
    public string? Password { get; set; }

    [Required, Compare(nameof(Password)), DataType(DataType.Password), WebField(Label = "The repeated password")]
    public string? Repeat { get; set; }
}

/// <summary>The second step: six digits.</summary>
[WebForm(Id = "screen-code", AntiBot = false)]
public sealed class ScreenCodeForm
{
    [Required, RegularExpression("[0-9]{6}", ErrorMessage = "Write the six digits of the code.")]
    public string? Code { get; set; }
}

/// <summary>What the full-screen pages can show. The error pages get only the first group on a real error.</summary>
public sealed record ScreenModel
{
    public string Theme { get; init; } = "plainsong";
    public string Scheme { get; init; } = "auto";
    public string Size { get; init; } = "m";
    public string Dir { get; init; } = "ltr";
    public string Page_title { get; init; } = "";
    public int Status_code { get; init; }
    public string Reason { get; init; } = "";
    public string Trace_id { get; init; } = "";
    public string Email { get; init; } = "";
    public string Name { get; init; } = "";
    public string Error { get; init; } = "";
    public string Sent { get; init; } = "";
    public int Wait { get; init; }
    public int Done { get; init; }
    public string Back_at { get; init; } = "";
    public bool Indefinite { get; init; }
    /// <summary>Where to go after signing in: a path of this site, or nothing.</summary>
    public string Return_url { get; init; } = "";
    public DateTimeOffset? Until { get; init; }
}

/// <summary>
/// The full-screen pages. The forms have AntiBot = false only because their HTML is written by hand; a real site leaves
/// it on (and writes the forms with {form:…}), and gives sign-in, register and forgotten password a rate limit.
/// There are no accounts in the gallery: the answers are made up, and a few words steer them.
/// A real site signs in with <c>request.Auth</c> (see docs/guide/screens.md) and never says whether an address has an account.
/// </summary>
public static class Screens
{
    private static readonly string[] States =
    [
        "sign-in", "sign-in-mirror", "sign-in-card", "sign-in-aurora", "sign-in-minimal", "sign-in-stepped", "sign-in-password", "register", "forgot",
        "new-password", "two-step", "check-email", "lock", "signed-out", "session-expired", "signed-out-idle", "idle", "locked",
        "approval", "welcome", "offline", "soon", "old-browser", "no-js"
    ];

    private static readonly int[] Errors = [400, 401, 403, 404, 405, 408, 429, 500, 502, 503, 504];

    public static void Map(WebContributionBuilder builder)
    {
        builder.MapForm<ScreenAddressForm>();
        builder.MapForm<ScreenSignInForm>();
        builder.MapForm<ScreenRegisterForm>();
        builder.MapForm<ScreenNewPasswordForm>();
        builder.MapForm<ScreenCodeForm>();

        foreach (var name in States) Show(name, "templates/screen-" + name, m => name == "locked" ? m with { Wait = 900 } : m);
        // The pages in the theme's errors/ folder, shown here with what each status would give them.
        foreach (var code in Errors)
            Show("error-" + code, "errors/" + code, m => m with { Status_code = code, Wait = code == 429 ? 45 : 0, Done = code == 503 ? 70 : 0, Back_at = code == 503 ? "07:00" : "" });
        Show("error-other", "errors/error", m => m with { Status_code = 418, Reason = "I'm a teapot" });
        Show("suspended", "errors/suspended", m => m with { Reason = "The same spam was sent to many members.", Until = DateTimeOffset.UtcNow.AddDays(7) });

        foreach (var layout in new[] { "sign-in", "sign-in-mirror", "sign-in-card", "sign-in-aurora", "sign-in-minimal" })
            Post(layout, async (r, ct) => await SignIn(r, "templates/screen-" + layout, ct));
        // Two posts to one address: the first has only the e-mail, the second the password as well.
        Post("sign-in-stepped", async (r, ct) =>
        {
            var posted = await r.ReadFormAsync(ct);
            if (posted.ContainsKey("password")) return await SignIn(r, "templates/screen-sign-in-password", ct);
            var sent = await r.Forms.BindAsync<ScreenAddressForm>(ct);
            var model = Model(r) with { Email = sent.Model.Email ?? "", Return_url = Back(posted["returnUrl"]) };
            return sent.IsValid
                ? WebResult.Page("templates/screen-sign-in-password", model)
                : Again("templates/screen-sign-in-stepped", model, First(sent.Errors));
        });
        Post("register", async (r, ct) =>
        {
            var sent = await r.Forms.BindAsync<ScreenRegisterForm>(ct);
            return sent.IsValid
                ? To("check-email")
                : Again("templates/screen-register", Model(r) with { Name = sent.Model.Name ?? "", Email = sent.Model.Email ?? "" }, First(sent.Errors));
        });
        Post("forgot", async (r, ct) =>
        {
            var sent = await r.Forms.BindAsync<ScreenAddressForm>(ct);
            // The same answer whether or not there is an account.
            return sent.IsValid ? To("check-email") : Again("templates/screen-forgot", Model(r) with { Email = sent.Model.Email ?? "" }, First(sent.Errors));
        });
        // Like the first time, the answer does not tell whether there is such an account.
        Post("check-email", async (r, ct) =>
        {
            var email = (await r.ReadFormAsync(ct))["email"].ToString();
            return WebResult.Page("templates/screen-check-email", Model(r) with
            {
                Email = email.Length <= 200 ? email : "",
                Sent = "If there is an account for that address, another message is on its way."
            });
        });
        Post("new-password", async (r, ct) =>
        {
            var sent = await r.Forms.BindAsync<ScreenNewPasswordForm>(ct);
            return sent.IsValid ? WebResult.Redirect("/screen/sign-in?changed=1") : Again("templates/screen-new-password", Model(r),
                // WebLogic's own words for a comparison name the fields; these are plainer.
                sent.Model.Password != sent.Model.Repeat ? "The two passwords are not the same." : First(sent.Errors));
        });
        Post("two-step", async (r, ct) =>
        {
            var sent = await r.Forms.BindAsync<ScreenCodeForm>(ct);
            var back = Back((await r.ReadFormAsync(ct))["returnUrl"]);
            var error = !sent.IsValid ? First(sent.Errors) : sent.Model.Code == "000000" ? "That code is not right. Wait for the next one." : "";
            return error.Length == 0 ? In(back) : Again("templates/screen-two-step", Model(r) with { Return_url = back }, error);
        });
        Post("lock", async (r, ct) => await SignIn(r, "templates/screen-lock", ct));
        Post("soon", async (r, ct) =>
        {
            var sent = await r.Forms.BindAsync<ScreenAddressForm>(ct);
            return sent.IsValid
                ? WebResult.Page("templates/screen-soon", Model(r) with { Sent = "Thank you. We write to you when it opens." })
                : Again("templates/screen-soon", Model(r), First(sent.Errors));
        });
        // A real site ends the session here: await r.Auth.SignOutAsync(cancellationToken: ct).
        Post("sign-out", (_, _) => ValueTask.FromResult<WebResult>(To("signed-out")));
        Post("idle-out", (_, _) => ValueTask.FromResult<WebResult>(To("signed-out-idle")));
        // Any request keeps a real session alive; there is nothing else to do.
        Post("keep", (_, _) => ValueTask.FromResult<WebResult>(WebResult.NoContent()));

        void Show(string name, string template, Func<ScreenModel, ScreenModel> add) =>
            builder.MapPage("/screen/" + name, (r, _) => ValueTask.FromResult<WebResult>(WebResult.Page(template, add(Model(r))))).AllowAnonymous();

        void Post(string name, Func<WebRequestContext, CancellationToken, ValueTask<WebResult>> answer) =>
            builder.MapPage("/screen/" + name, (r, ct) => answer(r, ct), "POST").AllowAnonymous().WithBodyLimit(8192);
    }

    private static async ValueTask<WebResult> SignIn(WebRequestContext request, string template, CancellationToken cancellationToken)
    {
        var sent = await request.Forms.BindAsync<ScreenSignInForm>(cancellationToken);
        var email = sent.Model.Email ?? "";
        var back = Back((await request.ReadFormAsync(cancellationToken))["returnUrl"]);
        var model = Model(request) with { Email = email, Return_url = back };
        if (!sent.IsValid) return Again(template, model, First(sent.Errors));
        // A locked account answers this whatever the password, so no guess is confirmed during the lock.
        if (email.StartsWith("locked@", StringComparison.OrdinalIgnoreCase)) return To("locked");
        if (sent.Model.Password!.Length < 8 || sent.Model.Password == "wrong") return Again(template, model, "The e-mail or the password is not right.");
        // Only somebody with the right password is told that the account waits for approval.
        if (email.StartsWith("waiting@", StringComparison.OrdinalIgnoreCase)) return To("approval");
        if (email.StartsWith("twostep@", StringComparison.OrdinalIgnoreCase))
            return WebResult.Redirect(back.Length == 0 ? "/screen/two-step" : "/screen/two-step?returnUrl=" + Uri.EscapeDataString(back));
        return In(back);
    }

    /// <summary>A return address from a request: a path on this site, else nothing. Never redirect to it unchecked.</summary>
    private static string Back(string? url) => WebUrl.SafeReturnUrl(url, "");

    private static WebResult In(string back) => back.Length == 0 ? To("welcome") : WebResult.Redirect(back);

    private static WebResult To(string name) => WebResult.Redirect("/screen/" + name);

    private static WebResult Again(string template, ScreenModel model, string error) => WebResult.Page(template, model with { Error = error }, statusCode: 422);

    private static string First(WebFormErrors errors) => errors.Fields.SelectMany(e => e.Value).Concat(errors.Form).FirstOrDefault() ?? "Please check what you wrote.";

    private static ScreenModel Model(WebRequestContext request) => new()
    {
        Theme = Pages.Themes.Contains(request.GetQuery("theme")) ? request.GetQuery("theme")! : "plainsong",
        Scheme = request.GetQuery("scheme") is "light" or "dark" ? request.GetQuery("scheme")! : "auto",
        Size = request.GetQuery("size") is "xs" or "s" or "l" or "xl" ? request.GetQuery("size")! : "m",
        Dir = request.GetQuery("dir") == "rtl" ? "rtl" : "ltr",
        Trace_id = request.HttpContext.TraceIdentifier,
        Return_url = Back(request.GetQuery("returnUrl")),
        Sent = request.GetQuery("changed") == "1" ? "Your new password is saved. Sign in with it." : ""
    };
}
