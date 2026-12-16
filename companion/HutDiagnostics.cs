using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using HarmonyLib;
using Kitchen;
using KitchenMods;
using Newtonsoft.Json;
using Unity.Collections;
using Unity.Entities;
using UnityEngine;

[assembly: AssemblyVersion("0.1.0.0")]

namespace HutDiagnostics
{
    // Observe the accepted Kitchen Designer layout, then the game's real teleport links.
    // No writes to game entities, random state, maps or save data.
    public sealed class Initializer : IModInitializer
    {
        private static bool started;
        public void PreInject() { }
        public void PostInject() { }
        public void PostActivate(Mod mod)
        {
            if (started) return;
            started = true;
            try
            {
                var harmony = new Harmony("local.plateup.hutdiagnostics");
                var system = typeof(ChristmasPlaceSheds);
                var replace = AccessTools.DeclaredMethod(system, "Replace");
                var update = AccessTools.DeclaredMethod(system, "OnUpdate");
                if (replace == null || update == null) throw new MissingMethodException("ChristmasPlaceSheds.Replace or OnUpdate");
                harmony.Patch(replace, postfix: Hook("Replaced"));
                harmony.Patch(update, prefix: Hook("BeginRun"), postfix: Hook("EndRun"));
                Debug.Log("[HutDiagnostics] Restaurant hooks ready. Reports: " + Capture.DirectoryPath);
                var loader = AccessTools.TypeByName("ONe.KitchenDesigner.KitchenDesigns.KitchenDesignLoader");
                var map = loader == null ? null : AccessTools.DeclaredMethod(loader, "CreateMapItem");
                if (map == null) throw new MissingMethodException("Kitchen Designer CreateMapItem not found; only restaurant capture is active.");
                harmony.Patch(map, postfix: Hook("Generated"));
                Debug.Log("[HutDiagnostics] Kitchen Designer hook ready.");
            }
            catch (Exception e) { Capture.Error("initialization", e); }
        }
        private static HarmonyMethod Hook(string name) { return new HarmonyMethod(typeof(Capture), name); }
    }

    internal sealed class Site
    {
        public string role;
        public int x, z, appliance;
        public Site(bool output, Vector3 p, int id)
        {
            role = output ? "output" : "input";
            x = (int)Math.Round(p.x); z = (int)Math.Round(p.z); appliance = id;
        }
    }

    internal sealed class Run
    {
        public readonly Dictionary<Entity, Site> placeholders = new Dictionary<Entity, Site>();
        public readonly Dictionary<Entity, Site> created = new Dictionary<Entity, Site>();
        public readonly List<Site> order = new List<Site>();
        public readonly List<string> errors = new List<string>();
    }

    internal static class Capture
    {
        // Installed Christmas Layout appliance IDs, not Unity asset path IDs.
        const int Input = 369884364, Output = -699013948, NorthPole = -851159532;
        static readonly string Session = Guid.NewGuid().ToString("N");
        public static string DirectoryPath { get { return Path.Combine(Application.persistentDataPath, "HutDiagnostics"); } }
        [ThreadStatic] static Run current;

        public static void Error(string stage, Exception e)
        {
            Debug.LogError("[HutDiagnostics] " + stage + ": " + e);
        }
        private static void Write(string stage, object data)
        {
            var now = DateTime.UtcNow;
            var id = Guid.NewGuid().ToString("N");
            var path = Path.Combine(DirectoryPath, now.ToString("yyyyMMdd-HHmmss-fff") + "-" + stage + "-" + id + ".json");
            var json = JsonConvert.SerializeObject(new {
                schema = 1, stage, id, session = Session, utc = now.ToString("o"),
                game = Application.version, unity = Application.unityVersion,
                gameModule = typeof(ChristmasPlaceSheds).Assembly.ManifestModule.ModuleVersionId,
                companion = typeof(Capture).Assembly.GetName().Version.ToString(), data
            }, Formatting.Indented);
            Directory.CreateDirectory(DirectoryPath);
            File.WriteAllText(path + ".tmp", json);
            File.Move(path + ".tmp", path);
            Debug.Log("[HutDiagnostics] " + stage + " saved: " + path);
        }

        // Postfix on the successful map creation path, not every decoration attempt.
        public static void Generated(Entity __0, KitchenData.RestaurantSetting __1, Seed __2)
        {
            try
            {
                if (__1.ID != NorthPole) return;
                var em = World.DefaultGameObjectInjectionWorld.EntityManager;
                var placements = em.GetBuffer<CLayoutAppliancePlacement>(__0);
                var sites = new List<Site>();
                var all = new List<object>();
                for (int i = 0; i < placements.Length; i++)
                {
                    var p = placements[i];
                    all.Add(new { appliance = p.Appliance, x = p.Position.x, z = p.Position.z });
                    if (p.Appliance == Input || p.Appliance == Output)
                        sites.Add(new Site(p.Appliance == Output, p.Position, p.Appliance));
                }
                var window = AccessTools.TypeByName("ONe.KitchenDesigner.KitchenDesignerWindow");
                var field = window == null ? null : AccessTools.Field(window, "_kitchenDesignValue");
                var text = field == null ? null : field.GetValue(null) as string;
                Write("generation", new {
                    seed = __2.StrValue.ToString(), seedInt = __2.IntValue, setting = __1.ID,
                    designerText = text == null ? null : text.Trim(), sites, placements = all
                });
            }
            catch (Exception e) { Error("reading generated layout", e); }
        }

        // Observe the very query the game is about to consume. It destroys these
        // placeholders before OnUpdate returns, so keep a copy of the roles now.
        public static void BeginRun(ChristmasPlaceSheds __instance, EntityQuery ___Sheds)
        {
            current = null;
            try
            {
                var em = __instance.EntityManager;
                using (var entities = ___Sheds.ToEntityArray(Allocator.Temp))
                {
                    if (entities.Length == 0) return;
                    var r = new Run();
                    for (int i = 0; i < entities.Length; i++)
                    {
                        var e = entities[i];
                        var hut = em.GetComponentData<CChristmasShedPlaceholder>(e);
                        var pos = em.GetComponentData<CPosition>(e);
                        var site = new Site(hut.IsOutput, pos.Position, hut.ShedID);
                        r.placeholders.Add(e, site);
                        r.order.Add(site);
                    }
                    current = r;
                }
            }
            catch (Exception e) { Error("reading hut placeholders", e); }
        }

        public static void Replaced(Entity __1, Entity __result)
        {
            if (current == null) return;
            try
            {
                if (__result == Entity.Null) { current.errors.Add("The game did not create a hut for " + __1); return; }
                current.created.Add(__result, current.placeholders[__1]);
            }
            catch (Exception e) { current.errors.Add(e.Message); Error("mapping replacement hut", e); }
        }

        public static void EndRun(ChristmasPlaceSheds __instance)
        {
            var r = current;
            current = null;
            if (r == null) return;
            try
            {
                var em = __instance.EntityManager;
                var pairs = new List<object>();
                var matched = new HashSet<Site>();
                foreach (var entry in r.created)
                {
                    var input = entry.Value;
                    if (input.role != "input") continue;
                    if (!em.Exists(entry.Key) || !em.HasComponent<CConveyTeleport>(entry.Key))
                    {
                        r.errors.Add("No teleport component for input " + input.x + "," + input.z); continue;
                    }
                    var target = em.GetComponentData<CConveyTeleport>(entry.Key).Target;
                    Site output;
                    if (!r.created.TryGetValue(target, out output) || output.role != "output" || !matched.Add(output))
                    {
                        r.errors.Add("Unrecognized or repeated target for " + entry.Key + ": " + target); continue;
                    }
                    matched.Add(input);
                    pairs.Add(new { input, output });
                }
                string seed = null;
                int? seedInt = null;
                try
                {
                    using (var query = em.CreateEntityQuery(ComponentType.ReadOnly<SFixedSeed>()))
                    using (var seeds = query.ToComponentDataArray<SFixedSeed>(Allocator.Temp))
                    {
                        if (seeds.Length == 1 && seeds[0].Seed.IsSet)
                        {
                            seed = seeds[0].Seed.StrValue.ToString(); seedInt = seeds[0].Seed.IntValue;
                        }
                    }
                }
                catch (Exception ex) { Error("reading restaurant seed", ex); }
                var unmatched = r.order.Where(s => !matched.Contains(s)).ToArray();
                Write("restaurant", new { seed, seedInt, sites = r.order, pairs, unmatched, errors = r.errors });
            }
            catch (Exception e) { Error("reading restaurant teleport targets", e); }
        }
    }
}
