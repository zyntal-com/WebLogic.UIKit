using System.ComponentModel.DataAnnotations;
using CL.WebLogic.Forms.Attributes;
using CL.WebLogic.Forms.Models;
using CL.WebLogic.Forms.Services;
using CL.WebLogic.Forms.Uploads;
using CL.WebLogic.Results;
using CL.WebLogic.Routing;
using CL.WebLogic.Routing.Services;
using CL.WebLogic.Runtime.Models;

namespace Gallery;

/// <summary>Controls of the kit on the fields of a WebLogic form: the form is configured, no HTML is written.</summary>
[WebForm(Id = "kit-fields", SubmitLabel = "Save")]
public sealed class KitFieldsForm
{
    [Range(1, 20), WebField(Label = "Boxes")]
    public int Boxes { get; set; } = 2;

    [Required, StringLength(200, MinimumLength = 10), DataType(DataType.Password), WebField(Label = "New password")]
    public string? Password { get; set; }

    [Required, RegularExpression("[0-9]{4}", ErrorMessage = "Four digits."), DataType(DataType.Password), WebField(Label = "Door code")]
    public string? DoorCode { get; set; }
}

/// <summary>Says which control each field gets.</summary>
public sealed class KitFieldsSetup : IWebFormConfigurator<KitFieldsForm>
{
    /// <inheritdoc/>
    public void Configure(WebFormBuilder<KitFieldsForm> form)
    {
        form.Field(x => x.Boxes).Attribute("data-wui", "counter");
        form.Field(x => x.Password).Attribute("data-wui", "password").Attribute("data-strength", "").Attribute("data-min", "10");
        form.Field(x => x.DoorCode).Attribute("data-wui", "keypad").Attribute("data-length", "4").Attribute("inputmode", "numeric").Attribute("autocomplete", "off");
    }
}

/// <summary>Pictures that are sent in parts, before the form: a dropzone and an editor.</summary>
[WebForm(Id = "kit-pictures", SubmitLabel = "Send the pictures")]
public sealed class KitPicturesForm
{
    [WebFile(Extensions = ".jpg,.png", MaxFiles = 4, MaxBytes = 5_000_000, InParts = true)]
    public List<WebUploadedFile> Photos { get; set; } = [];

    [WebFile(Extensions = ".jpg,.png", MaxBytes = 5_000_000, InParts = true)]
    public WebUploadedFile? Poster { get; set; }
}

/// <summary>The two file fields.</summary>
public sealed class KitPicturesSetup : IWebFormConfigurator<KitPicturesForm>
{
    /// <inheritdoc/>
    public void Configure(WebFormBuilder<KitPicturesForm> form)
    {
        form.Field(x => x.Photos).Attribute("data-wui", "dropzone");
        form.Field(x => x.Poster).Attribute("data-wui", "editor").Attribute("data-shape", "3:2");
    }
}

/// <summary>The posts of the two forms. Nothing is kept.</summary>
public static class KitForms
{
    /// <summary>Maps them.</summary>
    public static void Map(WebContributionBuilder builder, Func<WebRequestContext, object> model)
    {
        builder.MapPage("/forms/fields", async (r, ct) =>
        {
            var sent = await r.Forms.BindAsync<KitFieldsForm>(ct);
            return sent.IsValid ? FormResult.Success($"Saved {sent.Model.Boxes} boxes and the code {sent.Model.DoorCode}.") : sent.Invalid("Please check the marked fields.", "templates/forms", model(r));
        }, "POST").AllowAnonymous();
        builder.MapPage("/forms/pictures", async (r, ct) =>
        {
            var sent = await r.Forms.BindAsync<KitPicturesForm>(ct);
            var names = sent.Model.Photos.Select(one => one.FileName).Concat(sent.Model.Poster is { } poster ? [poster.FileName] : []);
            return sent.IsValid ? FormResult.Success($"Got: {string.Join(", ", names)}") : sent.Invalid("Please check the marked fields.", "templates/forms", model(r));
        }, "POST").AllowAnonymous();
    }
}
