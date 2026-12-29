using System.Text.Json.Nodes;
using CL.WebLogic;
using CL.WebLogic.Forms.Models;
using CL.WebLogic.Hosting.Services;
using CL.WebLogic.Routing.Models;
using Gallery;

var root = AppContext.GetData("GALLERY_ROOT") as string ?? Directory.GetCurrentDirectory();
var data = Path.GetFullPath(Environment.GetEnvironmentVariable("GALLERY_DATA") ?? Path.Combine(root, "data"));

// The site's configuration, and the toolkit libraries it does not use switched off.
Configure("CL.WebLogic", "weblogic", c =>
{
    c["siteName"] = "WebLogic.UIKit";
    c["uiKit"] = "weblogic-ui";
    c["theme"] = new JsonObject { ["localPath"] = "themes/gallery", ["templateChangeCheckSeconds"] = 1 };
    c["forms"] = new JsonObject { ["minSubmitSeconds"] = 0 };
});
foreach (var (library, section) in new[] { ("CL.Storage", "storage"), ("CL.GitHelper", "githelper"), ("CL.NetUtils", "netutils") })
    Configure(library, section, c => c["enabled"] = false);

var init = await CodeLogic.CodeLogic.InitializeAsync(o =>
{
    o.FrameworkRootPath = Path.Combine(data, "codelogic");
    o.ApplicationRootPath = Path.Combine(data, "app");
    o.HandleShutdownSignals = false;
});
if (!init.Success)
{
    await Console.Error.WriteLineAsync(init.Message);
    return 1;
}
await WebLogicBootstrap.LoadAsync();
await CodeLogic.CodeLogic.ConfigureAsync();
await CodeLogic.CodeLogic.StartAsync();

var builder = WebApplication.CreateBuilder(new WebApplicationOptions { Args = args, ContentRootPath = root });
builder.AddCodeLogicWebLogic(web => web
    .StopCodeLogicOnShutdown()
    .AddUiKit(Path.GetFullPath(Path.Combine(root, "../kit/ui-kits/weblogic-ui.uikit.json")))
    .AddForm<OrderForm>()
    .AddForm<SetupForm>()
    .AddForm<StoryForm>()
    .AddForm<KitFieldsForm>()
    .ConfigureForm<KitFieldsForm, KitFieldsSetup>()
    .AddForm<KitPicturesForm>()
    .ConfigureForm<KitPicturesForm, KitPicturesSetup>()
    .AddFormOptions("customers", [.. new[] { "Aarhus Cykler", "Birk & Søn", "Café Nord", "Delta Print", "Fjord Outdoor", "Havnens Fisk", "Lund Møbler", "Nordlys Energi", "Skovgaard", "Vestkysten Brød" }.Select(n => new WebFieldOption(n, n))])
    .AddContributor(new Pages(), new WebContributorDescriptor { Id = "gallery", Name = "Gallery" }));

var app = builder.Build();
app.UseCodeLogicWebLogic();
app.MapCodeLogicWebLogic();
await app.RunAsync();
return 0;

void Configure(string library, string section, Action<JsonObject> change)
{
    var path = Path.Combine(data, "codelogic", "Libraries", library, $"config.{section}.json");
    var json = File.Exists(path) ? (JsonObject)JsonNode.Parse(File.ReadAllText(path))! : [];
    change(json);
    Directory.CreateDirectory(Path.GetDirectoryName(path)!);
    File.WriteAllText(path, json.ToJsonString());
}
