using System.ComponentModel.DataAnnotations;
using CL.WebLogic.Forms.Attributes;
using CL.WebLogic.Forms.Models;
using CL.WebLogic.Forms.Uploads;

namespace Gallery;

/// <summary>Every field type WebLogic has, as somebody would really use it.</summary>
[WebForm(Id = "order", SubmitLabel = "Save order")]
public sealed class OrderForm
{
    [Required, StringLength(60), WebField(Placeholder = "Autumn delivery", Help = "Shown on the invoice")]
    public string? Title { get; set; }

    [Required, WebField(WebFieldType.Autocomplete, Help = "Start typing: Birk, Fjord, Lund…"), WebOptions(Provider = "customers")]
    public string? Customer { get; set; }

    [Required, WebField(WebFieldType.Select, Placeholder = "Choose a status"), WebOptions("draft|Draft", "open|Open", "paid|Paid", "late|Overdue")]
    public string? Status { get; set; }

    [WebField(WebFieldType.MultiSelect, Label = "Labels"), WebOptions("gift|Gift", "fragile|Fragile", "express|Express", "export|Export", "sample|Sample", "return|Return")]
    public List<string> Labels { get; set; } = [];

    [Required, WebField(Label = "Deliver on")]
    public DateOnly? DeliverOn { get; set; }

    public TimeOnly? Time { get; set; }

    [Range(1, 100000), WebField(Suffix = "kr.")]
    public decimal? Amount { get; set; }

    [WebField(WebFieldType.Range, Label = "Discount in %"), Range(0, 50)]
    public int Discount { get; set; } = 10;

    [Required, WebField(WebFieldType.Radio), WebOptions("post|Post", "van|Our own van", "pickup|Picked up")]
    public string? Shipping { get; set; }

    [WebField(Label = "Tell the customer"), WebOptions("mail|By e-mail", "sms|By text message")]
    public List<string> Notify { get; set; } = [];

    [WebField(WebFieldType.Switch, Label = "Repeat every month", Help = "Can be stopped at any time")]
    public bool Repeat { get; set; } = true;

    [WebField(WebFieldType.Color, Label = "Ribbon")]
    public string? Ribbon { get; set; } = "#c2410c";

    [WebFile(Extensions = ".pdf,.png,.jpg", MaxFiles = 3)]
    public List<WebUploadedFile> Attachments { get; set; } = [];

    [DataType(DataType.MultilineText), StringLength(500)]
    public string? Note { get; set; }

    [WebRepeater(Min = 1, Max = 4), WebField(Label = "Lines")]
    public List<OrderLine> Lines { get; set; } = [];

    [Range(typeof(bool), "true", "true", ErrorMessage = "The terms have to be accepted."), WebField(Label = "The customer has accepted the terms")]
    public bool Terms { get; set; }
}

/// <summary>A repeated line: its controls must work in rows added later, too.</summary>
public sealed class OrderLine
{
    [Required]
    public string? Product { get; set; }

    [WebField(Label = "Ready on")]
    public DateOnly? Ready { get; set; }

    [WebField(WebFieldType.Range, Label = "Quantity"), Range(1, 20)]
    public int Quantity { get; set; } = 5;
}

/// <summary>Rich text: [DataType(DataType.Html)] writes a textarea with data-wl-richtext, which the kit makes an editor.</summary>
[WebForm(Id = "story", SubmitLabel = "Save the text")]
public sealed class StoryForm
{
    [Required, DataType(DataType.Html), StringLength(4000), WebField(Label = "Product story", Help = "Shown on the product's page")]
    public string? Story { get; set; }
}

/// <summary>Three steps.</summary>
[WebForm(Id = "setup", SubmitLabel = "Finish")]
public sealed class SetupForm
{
    [WebStep("shop", Title = "Shop", Order = 1), Required]
    public string? ShopName { get; set; }

    [WebStep("people", Title = "People", Order = 2), Required, EmailAddress]
    public string? Owner { get; set; }

    [WebStep("look", Title = "Look", Order = 3), WebField(WebFieldType.Color)]
    public string? Colour { get; set; } = "#0f6b66";
}
