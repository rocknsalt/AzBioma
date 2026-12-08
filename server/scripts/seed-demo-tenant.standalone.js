"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// scripts/seed-demo-tenant.ts
var seed_demo_tenant_exports = {};
module.exports = __toCommonJS(seed_demo_tenant_exports);
var import_fs = __toESM(require("fs"));
var import_path = __toESM(require("path"));
var import_better_sqlite3 = __toESM(require("better-sqlite3"));

// scripts/demo/rng.ts
function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
var Rng = class {
  a;
  constructor(seed) {
    this.a = typeof seed === "string" ? hashString(seed) : seed >>> 0;
  }
  /** mulberry32 */
  next() {
    this.a = this.a + 1831565813 >>> 0;
    let t = this.a;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  }
  int(min, max) {
    return Math.floor(this.next() * (max - min + 1)) + min;
  }
  float(min, max, dp = 1) {
    return Number((min + this.next() * (max - min)).toFixed(dp));
  }
  chance(p) {
    return this.next() < p;
  }
  pick(arr) {
    return arr[Math.floor(this.next() * arr.length)];
  }
  weighted(items) {
    const total = items.reduce((s, [, w]) => s + w, 0);
    let r = this.next() * total;
    for (const [v, w] of items) {
      r -= w;
      if (r <= 0) return v;
    }
    return items[items.length - 1][0];
  }
  shuffle(arr) {
    const out = [...arr];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }
  sample(arr, n) {
    return this.shuffle(arr).slice(0, n);
  }
  hex(len) {
    let s = "";
    while (s.length < len) s += Math.floor(this.next() * 16).toString(16);
    return s;
  }
  /** Random version-4 shaped GUID. */
  guid() {
    const h = this.hex(32);
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-${"89ab"[Math.floor(this.next() * 4)]}${h.slice(17, 20)}-${h.slice(20, 32)}`;
  }
};
var rngFor = (...parts) => new Rng(parts.join("|"));
var DAY = 864e5;
var addDays = (d, n) => new Date(d.getTime() + n * DAY);
var isoDate = (d) => d.toISOString().slice(0, 10);
var daysBetween = (later, earlier) => Math.floor((later.getTime() - earlier.getTime()) / DAY);
var dmy = (d) => `${String(d.getUTCDate()).padStart(2, "0")}.${String(d.getUTCMonth() + 1).padStart(2, "0")}.${d.getUTCFullYear()}`;

// scripts/demo/names.ts
var FIRST_NAMES = [
  "Aiden",
  "Alicja",
  "Amara",
  "Anders",
  "Anya",
  "Arjun",
  "Beatrix",
  "Bruno",
  "Callum",
  "Camille",
  "Carlos",
  "Chiara",
  "Dario",
  "Dmitri",
  "Elena",
  "Elif",
  "Emil",
  "Farah",
  "Felix",
  "Freya",
  "Gabriel",
  "Greta",
  "Hana",
  "Henrik",
  "Ingrid",
  "Isla",
  "Ivan",
  "Jakub",
  "Jonas",
  "Julia",
  "Kai",
  "Karolina",
  "Lars",
  "Laila",
  "Leon",
  "Lucia",
  "Magnus",
  "Maja",
  "Marco",
  "Mateusz",
  "Mei",
  "Mila",
  "Nadia",
  "Nils",
  "Noor",
  "Olga",
  "Oscar",
  "Paula",
  "Pavel",
  "Petra",
  "Rafael",
  "Rania",
  "Rhys",
  "Sana",
  "Sebastian",
  "Selin",
  "Sofia",
  "Stefan",
  "Tariq",
  "Thea",
  "Tomasz",
  "Uma",
  "Viktor",
  "Wanda",
  "Yara",
  "Yusuf",
  "Zofia",
  "Zoran"
];
var LAST_NAMES = [
  "Albrecht",
  "Andersson",
  "Bergstrom",
  "Bianchi",
  "Brandt",
  "Castillo",
  "Chaudhry",
  "Cieslak",
  "Dahl",
  "Demir",
  "Dubois",
  "Eriksen",
  "Fischer",
  "Fontaine",
  "Gallagher",
  "Grabowski",
  "Haas",
  "Hoffmann",
  "Ibrahim",
  "Jankowski",
  "Jensen",
  "Kaminski",
  "Keller",
  "Kowalczyk",
  "Kruger",
  "Lindqvist",
  "Lopez",
  "Madsen",
  "Marek",
  "Moreau",
  "Nakamura",
  "Novak",
  "Nowicki",
  "Okafor",
  "Olsen",
  "Pereira",
  "Petrov",
  "Quinn",
  "Ricci",
  "Rosen",
  "Sandberg",
  "Santos",
  "Schaefer",
  "Silva",
  "Sokolov",
  "Stein",
  "Svensson",
  "Tanaka",
  "Thorsen",
  "Vasquez",
  "Vogel",
  "Walker",
  "Wojcik",
  "Yilmaz",
  "Zielinski"
];
var DEPARTMENTS = [
  { name: "Engineering", weight: 22, titles: ["Software Engineer", "Senior Software Engineer", "DevOps Engineer", "Cloud Engineer", "QA Engineer", "Engineering Manager"] },
  { name: "IT Operations", weight: 9, titles: ["Systems Administrator", "Cloud Architect", "Service Desk Analyst", "Network Engineer", "IT Manager"] },
  { name: "Finance", weight: 8, titles: ["Financial Analyst", "Accountant", "Controller", "Procurement Specialist"] },
  { name: "Sales", weight: 14, titles: ["Account Executive", "Sales Manager", "Business Development Rep", "Solutions Consultant"] },
  { name: "Marketing", weight: 7, titles: ["Marketing Specialist", "Content Manager", "Digital Marketing Lead"] },
  { name: "Customer Support", weight: 10, titles: ["Support Agent", "Support Team Lead", "Customer Success Manager"] },
  { name: "Human Resources", weight: 4, titles: ["HR Business Partner", "Recruiter", "People Operations Lead"] },
  { name: "Operations", weight: 8, titles: ["Operations Coordinator", "Logistics Planner", "Supply Chain Analyst"] },
  { name: "Legal", weight: 2, titles: ["Legal Counsel", "Compliance Officer"] },
  { name: "Warehouse", weight: 8, titles: ["Warehouse Operator", "Shift Supervisor", "Forklift Operator"], frontline: true },
  { name: "Retail Stores", weight: 8, titles: ["Store Associate", "Store Manager", "Visual Merchandiser"], frontline: true }
];
var CITIES = ["Amsterdam", "Warsaw", "Berlin", "Gdansk", "Rotterdam", "Prague"];

// scripts/demo/world.ts
var LOCATIONS = { weu: "westeurope", neu: "northeurope", gwc: "germanywestcentral" };
var GUEST_COMPANIES = ["Brightline Consulting", "Northwind Logistics Partner", "Cobalt Analytics", "Harbor & Finch Legal", "Lumen Design Studio", "Verdant Auditors"];
var GUEST_DOMAINS = ["brightline-consulting.example", "nwlogistics-partner.example", "cobaltanalytics.example", "harborfinch-legal.example", "lumendesign.example", "verdantaudit.example"];
function weeklyRunDates(weeks, from) {
  const d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()));
  while (d.getUTCDay() !== 1) d.setUTCDate(d.getUTCDate() - 1);
  return Array.from({ length: weeks }, (_, i) => addDays(d, -7 * (weeks - 1 - i)));
}
function buildWorld(opts) {
  const seed = opts.seed ?? "azpilot-demo-v1";
  const tenantName = opts.tenantName ?? "AzPilot";
  const domain = `${tenantName.toLowerCase()}.onmicrosoft.com`;
  const r = new Rng(`${seed}|tenant`);
  const runDates = weeklyRunDates(opts.weeks, opts.now);
  const latest = runDates[runDates.length - 1];
  const subs = [
    { id: r.guid(), name: `${tenantName}-Prod`, short: "prod" },
    { id: r.guid(), name: `${tenantName}-NonProd`, short: "nonprod" },
    { id: r.guid(), name: `${tenantName}-Sandbox`, short: "sandbox" }
  ];
  const sub = (short) => subs.find((s) => s.short === short);
  const pr = new Rng(`${seed}|people`);
  const people = [];
  const usedUpn = /* @__PURE__ */ new Set();
  const memberCount = 118;
  const deptPool = [];
  for (const d of DEPARTMENTS) for (let i = 0; i < d.weight; i++) deptPool.push(d.name);
  const makeName = () => {
    for (; ; ) {
      const first = pr.pick(FIRST_NAMES), last = pr.pick(LAST_NAMES);
      const upn = `${first}.${last}@${domain}`.toLowerCase();
      if (!usedUpn.has(upn)) {
        usedUpn.add(upn);
        return { first, last, upn };
      }
    }
  };
  const itRoles = ["Cloud Architect", "Cloud Engineer", "DevOps Engineer", "Systems Administrator", "IT Manager", "Network Engineer"];
  for (let i = 0; i < memberCount; i++) {
    const { first, last, upn } = makeName();
    const dept = i < itRoles.length ? "IT Operations" : pr.pick(deptPool);
    const dd = DEPARTMENTS.find((d) => d.name === dept);
    const title = i < itRoles.length ? itRoles[i] : pr.pick(dd.titles);
    const created = addDays(latest, -pr.int(40, 1500));
    let activity = pr.weighted([["daily", 62], ["weekly", 17], ["stale", 15], ["never", 3]]);
    if (i < itRoles.length) activity = "daily";
    if (created.getTime() > addDays(latest, -45).getTime() && activity === "stale") activity = "weekly";
    const enabled = !(i >= itRoles.length && pr.chance(0.07));
    const disabledOn = enabled ? null : addDays(latest, -pr.int(20, 200));
    if (!enabled) activity = pr.chance(0.85) ? "daily" : "weekly";
    const stale = activity === "stale" ? addDays(latest, -pr.int(96, 420)) : disabledOn ? addDays(disabledOn, -pr.int(0, 9)) : null;
    people.push({
      id: pr.guid(),
      displayName: `${first} ${last}`,
      first,
      last,
      upn,
      mail: upn,
      department: dept,
      jobTitle: title,
      city: pr.pick(CITIES),
      kind: "member",
      enabled,
      createdOn: created,
      frontline: !!dd.frontline,
      licenses: [],
      activity,
      staleSince: stale,
      disabledOn,
      copilotInactive: false,
      teamsInactive: false
    });
  }
  for (let i = 0; i < 22; i++) {
    const first = pr.pick(FIRST_NAMES), last = pr.pick(LAST_NAMES);
    const gi = pr.int(0, GUEST_DOMAINS.length - 1);
    const mail = `${first}.${last}@${GUEST_DOMAINS[gi]}`.toLowerCase();
    if (usedUpn.has(mail)) continue;
    usedUpn.add(mail);
    const activity = pr.weighted([["weekly", 30], ["stale", 50], ["never", 20]]);
    people.push({
      id: pr.guid(),
      displayName: `${first} ${last} (${GUEST_COMPANIES[gi].split(" ")[0]})`,
      first,
      last,
      upn: `${mail.replace("@", "_")}#EXT#@${domain}`,
      mail,
      department: "",
      jobTitle: "",
      city: "",
      kind: "guest",
      enabled: true,
      createdOn: addDays(latest, -pr.int(30, 900)),
      frontline: false,
      licenses: [],
      activity,
      staleSince: activity === "stale" ? addDays(latest, -pr.int(100, 520)) : null,
      disabledOn: null,
      copilotInactive: false,
      teamsInactive: false,
      company: GUEST_COMPANIES[gi]
    });
  }
  const members = people.filter((p) => p.kind === "member");
  const guests = people.filter((p) => p.kind === "guest");
  const lr = new Rng(`${seed}|licenses`);
  for (const p of members) {
    if (p.frontline) {
      p.licenses.push("SPE_F1");
      continue;
    }
    const itOrFinance = p.department === "IT Operations" || p.department === "Legal" || p.department === "Finance" && lr.chance(0.5);
    p.licenses.push(itOrFinance || lr.chance(0.18) ? "SPE_E5" : "SPE_E3");
    if (p.department === "IT Operations" || p.department === "Engineering" && lr.chance(0.25)) p.licenses.push("AAD_PREMIUM_P2");
    if ((p.department === "Finance" || p.department === "Sales") && lr.chance(0.4)) p.licenses.push("POWER_BI_PRO");
  }
  const copilotCandidates = lr.sample(members.filter((p) => !p.frontline && p.enabled), 15);
  copilotCandidates.forEach((p, i) => {
    p.licenses.push("Microsoft_365_Copilot");
    p.copilotInactive = i < 5;
  });
  const leavers = members.filter((p) => !p.enabled);
  leavers.slice(0, 4).forEach(() => {
  });
  leavers.slice(4).forEach((p) => {
    p.licenses = [];
  });
  const dup = lr.sample(members.filter((p) => p.enabled && !p.frontline && p.licenses.includes("SPE_E5")), 4);
  dup.slice(0, 2).forEach((p) => p.licenses.push("EMSPREMIUM"));
  const dup2 = lr.sample(members.filter((p) => p.enabled && p.licenses.includes("SPE_E3") && !p.licenses.includes("EMSPREMIUM")), 3);
  dup2.slice(0, 2).forEach((p) => p.licenses.push("OFFICESUBSCRIPTION"));
  dup2.slice(2).forEach((p) => p.licenses.push("AAD_PREMIUM"));
  lr.sample(members.filter((p) => p.enabled && p.licenses.length > 0), 8).forEach((p) => {
    p.teamsInactive = true;
  });
  lr.sample(members.filter((p) => p.enabled && !p.frontline && !p.licenses.includes("SPE_E5")), 5).forEach((p) => {
    p.licenses = [];
  });
  lr.sample(guests, 3).forEach((g) => g.licenses.push("SPE_E3"));
  const admins = members.filter((p) => p.department === "IT Operations").slice(0, 6);
  const rr = new Rng(`${seed}|rgs`);
  const costCentre = {};
  const cc = (app) => costCentre[app] ??= `CC-${rr.int(1100, 4900)}`;
  const owner = () => rr.pick(admins).upn;
  const rgs = [];
  const add = (sb, name, loc, env, app, extra = {}, tagged = true) => {
    const tags = tagged ? { Environment: env, Application: app, CostCenter: cc(app), Owner: owner(), ...extra } : {};
    rgs.push({ sub: sub(sb), name, location: LOCATIONS[loc], env, app, tags, createdOn: addDays(latest, -rr.int(60, 1100)) });
  };
  add("prod", "rg-hub-network-prod-weu-001", "weu", "Shared", "Hub Network");
  add("prod", "rg-hub-network-prod-neu-001", "neu", "Shared", "Hub Network");
  add("prod", "rg-erp-prod-weu-001", "weu", "Production", "ERP");
  add("prod", "rg-webshop-prod-weu-001", "weu", "Production", "Webshop");
  add("prod", "rg-crm-prod-weu-001", "weu", "Production", "CRM");
  add("prod", "rg-data-platform-prod-weu-001", "weu", "Production", "Data Platform");
  add("prod", "rg-hr-portal-prod-weu-001", "weu", "Production", "HR Portal");
  add("prod", "rg-avd-prod-weu-001", "weu", "Production", "Virtual Desktop");
  add("prod", "rg-monitoring-prod-weu-001", "weu", "Shared", "Monitoring");
  add("prod", "rg-backup-prod-weu-001", "weu", "Shared", "Backup");
  add("prod", "rg-security-prod-weu-001", "weu", "Shared", "Security");
  add("prod", "rg-integration-prod-weu-001", "weu", "Production", "Integration");
  add("nonprod", "rg-erp-test-weu-001", "weu", "Staging", "ERP");
  add("nonprod", "rg-erp-dev-weu-001", "weu", "Development", "ERP");
  add("nonprod", "rg-webshop-test-weu-001", "weu", "Staging", "Webshop");
  add("nonprod", "rg-crm-dev-weu-001", "weu", "Development", "CRM");
  add("nonprod", "rg-data-platform-dev-weu-001", "weu", "Development", "Data Platform");
  add("nonprod", "rg-devops-shared-weu-001", "weu", "Shared", "DevOps");
  add("nonprod", "rg-integration-test-weu-001", "weu", "Staging", "Integration");
  add("nonprod", "rg-poc-iot-neu-001", "neu", "Development", "IoT Pilot");
  const sbx = rr.sample(members.filter((p) => p.department === "Engineering" || p.department === "IT Operations"), 6);
  sbx.forEach((p, i) => {
    const exp = addDays(latest, rr.int(-25, 70)).toISOString().slice(0, 10);
    add(
      "sandbox",
      `rg-sandbox-${p.first.toLowerCase()}-${String(i + 1).padStart(3, "0")}`,
      "weu",
      "Sandbox",
      "Sandbox",
      { Owner: p.upn, Expiration: exp, CostCenter: "CC-0000" }
    );
  });
  add("sandbox", "rg-hackathon-q3-weu-001", "weu", "Sandbox", "Hackathon", { Expiration: addDays(latest, -12).toISOString().slice(0, 10) });
  add("prod", "NetworkWatcherRG", "weu", "Shared", "Network Watcher", {}, false);
  add("prod", "DefaultResourceGroup-WEU", "weu", "Shared", "Default", {}, false);
  add("prod", "cloud-shell-storage-westeurope", "weu", "Shared", "Cloud Shell", {}, false);
  add("prod", "AzureBackupRG_westeurope_1", "weu", "Shared", "Backup", {}, false);
  add("nonprod", "rg-temp-migration-test", "weu", "Development", "Migration", {}, false);
  add("sandbox", "rg-test-1", "weu", "Sandbox", "Test", {}, false);
  return {
    seed,
    tenantId: r.guid(),
    tenantName,
    domain,
    runDates,
    latest,
    subs,
    rgs,
    people,
    members,
    guests,
    admins,
    locationOf: (code) => LOCATIONS[code]
  };
}
function lastSignIn(p, runDate) {
  if (p.activity === "never") return null;
  if (p.activity === "stale") return p.staleSince;
  if (p.disabledOn && runDate.getTime() >= p.disabledOn.getTime()) return p.staleSince;
  const g = rngFor(p.id, runDate.toISOString().slice(0, 10), "signin");
  const ago = p.activity === "daily" ? g.int(0, 2) : g.int(1, 11);
  const d = addDays(runDate, -ago);
  return d.getTime() < p.createdOn.getTime() ? addDays(p.createdOn, 1) : d;
}
var existsAt = (p, runDate) => p.createdOn.getTime() <= runDate.getTime();
var enabledAt = (p, runDate) => p.enabled || p.disabledOn !== null && runDate.getTime() < p.disabledOn.getTime();

// scripts/demo/azure/common.ts
var present = (l, w) => l.from <= w && (l.to === null || w < l.to);
function findingLife(g, weeks, resolvedBias = 0.22, newBias = 0.2) {
  const x = g.next();
  if (x < resolvedBias) return { from: 0, to: g.int(2, Math.max(2, weeks - 1)) };
  if (x < resolvedBias + newBias) return { from: g.int(1, Math.max(1, weeks - 1)), to: null };
  return { from: 0, to: null };
}
var stable = () => ({ from: 0, to: null });
var tagsOf = (rg, extra = {}) => ({ ...rg.tags, ...extra });
var armId = (rg, provider, type, name) => `/subscriptions/${rg.sub.id}/resourceGroups/${rg.name}/providers/${provider}/${type}/${name}`;
var azRow = (rg, row) => ({ SubscriptionName: rg.sub.name, SubscriptionId: rg.sub.id, ...row });
var argTags = (t) => Object.keys(t).length ? t : null;
function details(ctx, rg, type, name, extra, tags) {
  const [provider, ...rest] = type.split("/");
  return {
    id: armId(rg, provider, rest.join("/"), name),
    name,
    type: type.toLowerCase(),
    tenantId: ctx.world.tenantId,
    kind: "",
    location: rg.location,
    resourceGroup: rg.name,
    subscriptionId: rg.sub.id,
    managedBy: "",
    sku: null,
    plan: null,
    properties: {},
    tags: argTags(tags),
    identity: null,
    zones: null,
    extendedLocation: null,
    ...extra
  };
}
function rgNamed(ctx, name) {
  const rg = ctx.world.rgs.find((r) => r.name === name);
  if (!rg) throw new Error(`demo world has no resource group ${name}`);
  return rg;
}
function wobble(base, pct, ...key) {
  const g = rngFor("wobble", ...key);
  return base * (1 + (g.next() * 2 - 1) * pct);
}
var round = (n, dp = 1) => Number(n.toFixed(dp));
var empty = () => ({ az: {}, kql: {} });

// scripts/demo/azure/compute.ts
var VMS = [
  { name: "vm-erp-app-01", rg: "rg-erp-prod-weu-001", size: "Standard_D4s_v5", os: "Windows", profile: "active" },
  { name: "vm-erp-app-02", rg: "rg-erp-prod-weu-001", size: "Standard_D4s_v5", os: "Windows", profile: "active" },
  { name: "vm-erp-app-03", rg: "rg-erp-prod-weu-001", size: "Standard_D8s_v5", os: "Windows", profile: "oversized" },
  { name: "vm-erp-sql-01", rg: "rg-erp-prod-weu-001", size: "Standard_E8s_v5", os: "Windows", profile: "active" },
  { name: "vm-erp-app-t01", rg: "rg-erp-test-weu-001", size: "Standard_D4s_v5", os: "Windows", profile: "schedule" },
  { name: "vm-erp-sql-t01", rg: "rg-erp-test-weu-001", size: "Standard_E4s_v5", os: "Windows", profile: "schedule" },
  { name: "vm-erp-dev-01", rg: "rg-erp-dev-weu-001", size: "Standard_D2s_v5", os: "Windows", profile: "inactive", then: { week: 5, profile: "dealloc" } },
  { name: "vm-crm-web-01", rg: "rg-crm-prod-weu-001", size: "Standard_D2s_v5", os: "Linux", profile: "active" },
  { name: "vm-crm-web-02", rg: "rg-crm-prod-weu-001", size: "Standard_D2s_v5", os: "Linux", profile: "active" },
  { name: "vm-crm-db-01", rg: "rg-crm-prod-weu-001", size: "Standard_E4s_v5", os: "Linux", profile: "active" },
  { name: "vm-crm-dev-01", rg: "rg-crm-dev-weu-001", size: "Standard_B2s", os: "Linux", profile: "inactive" },
  { name: "vm-dp-etl-01", rg: "rg-data-platform-prod-weu-001", size: "Standard_D8s_v5", os: "Linux", profile: "active" },
  { name: "vm-dp-etl-02", rg: "rg-data-platform-prod-weu-001", size: "Standard_D8s_v5", os: "Linux", profile: "oversized", then: { week: 4, profile: "active" } },
  { name: "vm-dp-dev-01", rg: "rg-data-platform-dev-weu-001", size: "Standard_D4s_v5", os: "Linux", profile: "dealloc" },
  { name: "vm-hub-dc-01", rg: "rg-hub-network-prod-weu-001", size: "Standard_D2s_v5", os: "Windows", profile: "active" },
  { name: "vm-hub-dc-02", rg: "rg-hub-network-prod-weu-001", size: "Standard_D2s_v5", os: "Windows", profile: "active" },
  { name: "vm-hub-jump-01", rg: "rg-hub-network-prod-weu-001", size: "Standard_B2ms", os: "Windows", profile: "schedule" },
  { name: "vm-avd-sh-01", rg: "rg-avd-prod-weu-001", size: "Standard_D4s_v5", os: "Windows", profile: "active" },
  { name: "vm-avd-sh-02", rg: "rg-avd-prod-weu-001", size: "Standard_D4s_v5", os: "Windows", profile: "active" },
  { name: "vm-avd-sh-03", rg: "rg-avd-prod-weu-001", size: "Standard_D4s_v5", os: "Windows", profile: "active" },
  { name: "vm-avd-sh-04", rg: "rg-avd-prod-weu-001", size: "Standard_D4s_v5", os: "Windows", profile: "schedule" },
  { name: "vm-avd-sh-05", rg: "rg-avd-prod-weu-001", size: "Standard_D4s_v5", os: "Windows", profile: "oversized" },
  { name: "vm-avd-sh-06", rg: "rg-avd-prod-weu-001", size: "Standard_D4s_v5", os: "Windows", profile: "dealloc" },
  { name: "vm-devops-agent-01", rg: "rg-devops-shared-weu-001", size: "Standard_D4s_v5", os: "Linux", profile: "active" },
  { name: "vm-devops-agent-02", rg: "rg-devops-shared-weu-001", size: "Standard_D4s_v5", os: "Linux", profile: "schedule" },
  { name: "vm-devops-agent-03", rg: "rg-devops-shared-weu-001", size: "Standard_D4s_v5", os: "Linux", profile: "dealloc" },
  { name: "vm-mon-01", rg: "rg-monitoring-prod-weu-001", size: "Standard_D2s_v5", os: "Linux", profile: "active" },
  { name: "vm-int-sftp-01", rg: "rg-integration-prod-weu-001", size: "Standard_B2s", os: "Linux", profile: "inactive" },
  { name: "vm-int-bridge-01", rg: "rg-integration-prod-weu-001", size: "Standard_D4s_v5", os: "Windows", profile: "oversized" },
  { name: "vm-mig-test-01", rg: "rg-temp-migration-test", size: "Standard_D4s_v5", os: "Windows", profile: "inactive" }
];
var vmProfileAt = (vm, w) => vm.then && w >= vm.then.week ? vm.then.profile : vm.profile;
function vmStatus(power, avg, biz, off) {
  if (power === "deallocated") return "DEALLOCATED";
  if (avg !== null && avg < 1) return "INACTIVE";
  if (avg !== null && avg < 4) return "OVERSIZED";
  if (power === "running" && biz !== null && off !== null && biz >= 5 && off < 2) return "SCHEDULE CANDIDATE";
  return "ACTIVE";
}
function vmMetrics(profile, name, w) {
  const g = rngFor("vm", name, w);
  switch (profile) {
    case "dealloc":
      return { power: "deallocated", avg: null, biz: null, off: null };
    case "inactive":
      return { power: "running", avg: round(g.float(0.2, 0.9), 1), biz: round(g.float(0.3, 1.2), 1), off: round(g.float(0.1, 0.7), 1) };
    case "oversized": {
      const a = round(g.float(1.6, 3.7), 1);
      return { power: "running", avg: a, biz: round(a * 1.6, 1), off: round(a * 0.6, 1) };
    }
    case "schedule": {
      const biz = round(g.float(14, 32), 1), off = round(g.float(0.4, 1.7), 1);
      return { power: "running", avg: round(biz * 0.24 + off * 0.76, 1), biz, off };
    }
    default: {
      const a = round(g.float(11, 58), 1);
      return { power: "running", avg: a, biz: round(a * 1.35, 1), off: round(a * 0.55, 1) };
    }
  }
}
var compute = (ctx, w) => {
  const out = empty();
  const runDate = ctx.world.runDates[w];
  const g0 = rngFor("compute-inventory");
  out.az["Az-Report-VM.ps1"] = VMS.map((vm) => {
    const rg = rgNamed(ctx, vm.rg);
    const profile = vmProfileAt(vm, w);
    const m = vmMetrics(profile, vm.name, w);
    return azRow(rg, {
      Name: vm.name,
      // Get-AzVM reports resource groups upper-cased
      ResourceGroup: rg.name.toUpperCase(),
      Location: rg.location,
      VmSize: vm.size,
      PowerState: m.power,
      OsType: vm.os,
      AvgCpuPct: m.avg,
      BusinessHrsCpu: m.biz,
      OffHoursCpu: m.off,
      Status: vmStatus(m.power, m.avg, m.biz, m.off)
    });
  });
  const diskDefs = [
    { name: "vm-erp-app-old-01_OsDisk_1_c41d9e0a2b7f4f1c8d3a6b5e9f0c1d2e", rg: "rg-erp-prod-weu-001", sku: "Premium_LRS", sizeGB: 127 },
    { name: "vm-erp-app-old-01_DataDisk_0", rg: "rg-erp-prod-weu-001", sku: "Premium_LRS", sizeGB: 512 },
    { name: "disk-sql-restore-temp-01", rg: "rg-erp-test-weu-001", sku: "StandardSSD_LRS", sizeGB: 1024 },
    { name: "vm-crm-web-03_OsDisk_1_7a02f1c9e4d84b3a9c5e6d7f8a9b0c1d", rg: "rg-crm-prod-weu-001", sku: "StandardSSD_LRS", sizeGB: 64 },
    { name: "datadisk-dp-staging-old", rg: "rg-data-platform-prod-weu-001", sku: "Premium_LRS", sizeGB: 2048 },
    { name: "vm-dp-poc-01_OsDisk_1_90be1c2d3e4f4a5b8c6d7e8f9a0b1c2d", rg: "rg-data-platform-dev-weu-001", sku: "Standard_LRS", sizeGB: 128 },
    { name: "vm-sbx-old-01_OsDisk_1_1f2e3d4c5b6a47889a0b1c2d3e4f5a6b", rg: ctx.world.rgs.find((r) => r.name.startsWith("rg-sandbox-")).name, sku: "StandardSSD_LRS", sizeGB: 128 },
    { name: "disk-migration-staging-01", rg: "rg-temp-migration-test", sku: "Premium_LRS", sizeGB: 256 },
    { name: "vm-hackathon-gpu-01_OsDisk_1_aa11bb22cc33445566778899aabbccdd", rg: "rg-hackathon-q3-weu-001", sku: "Premium_LRS", sizeGB: 256 }
  ].map((d, i) => {
    const g = rngFor("disk", d.name);
    return { ...d, created: addDays(ctx.world.latest, -g.int(35, 620)), life: findingLife(g, ctx.weeks, 0.28, 0.12), tags: {} };
  });
  out.kql["Managed-Disks.kql"] = diskDefs.filter((d) => present(d.life, w)).map((d) => {
    const rg = ctx.world.rgs.find((r) => r.name === d.rg) ?? rgNamed(ctx, "rg-temp-migration-test");
    const tags = argTags(tagsOf(rg, { Environment: rg.env })) ?? {};
    const timeCreated = d.created.toISOString().replace(/\.\d{3}Z$/, ".0000000Z").replace("Z", "Z");
    return {
      name: d.name,
      subscriptionId: rg.sub.id,
      Resource: armId(rg, "Microsoft.Compute", "disks", d.name),
      resourceGroup: rg.name.toLowerCase(),
      location: rg.location,
      diskType: d.sku,
      diskSizeGB: d.sizeGB,
      timeCreated,
      tags,
      Details: details(ctx, rg, "microsoft.compute/disks", d.name, {
        sku: { name: d.sku, tier: d.sku.startsWith("Premium") ? "Premium" : "Standard" },
        properties: { diskSizeGB: d.sizeGB, diskState: "Unattached", timeCreated, osType: d.name.includes("OsDisk") ? "Windows" : void 0, encryption: { type: "EncryptionAtRestWithPlatformKey" }, networkAccessPolicy: "AllowAll", provisioningState: "Succeeded" },
        managedBy: "",
        zones: null
      }, tags)
    };
  });
  const snapSeeds = [
    ["snap-vm-erp-sql-01-pre-upgrade-2025-09", "rg-erp-prod-weu-001", 1024, "Premium_LRS", false, 410, "Yes"],
    ["snap-vm-erp-app-01-weekly-w43", "rg-erp-prod-weu-001", 127, "Standard_LRS", true, 6, "Yes"],
    ["snap-vm-erp-app-01-weekly-w41", "rg-erp-prod-weu-001", 127, "Standard_LRS", true, 20, "Yes"],
    ["snap-vm-erp-app-01-weekly-w36", "rg-erp-prod-weu-001", 127, "Standard_LRS", true, 55, "Yes"],
    ["snap-vm-crm-db-01-pre-patch", "rg-crm-prod-weu-001", 256, "Premium_LRS", false, 131, "Yes"],
    ["snap-vm-dp-etl-02-baseline", "rg-data-platform-prod-weu-001", 512, "Premium_LRS", false, 264, "Yes"],
    ["snap-vm-old-web-01-final", "rg-webshop-prod-weu-001", 128, "Standard_LRS", false, 390, "No"],
    ["snap-vm-old-web-02-final", "rg-webshop-prod-weu-001", 128, "Standard_LRS", false, 390, "No"],
    ["snap-vm-hub-dc-01-pre-ad-upgrade", "rg-hub-network-prod-weu-001", 128, "Standard_LRS", false, 188, "Yes"],
    ["snap-migration-dump-2025-11", "rg-temp-migration-test", 2048, "Standard_LRS", false, 351, "Unknown"],
    ["snap-vm-devops-agent-01-golden", "rg-devops-shared-weu-001", 64, "Standard_LRS", false, 94, "Yes"],
    ["snap-vm-crm-web-01-daily", "rg-crm-prod-weu-001", 64, "Standard_LRS", true, 2, "Yes"],
    ["snap-vm-erp-sql-01-daily", "rg-erp-prod-weu-001", 1024, "Premium_LRS", true, 1, "Yes"],
    ["snap-sandbox-experiment-03", "rg-test-1", 64, "Standard_LRS", false, 71, "Unknown"]
  ];
  const snaps = snapSeeds.map(([name, rg, sizeGB, sku, incremental, ageAtLatest, sourceExists]) => {
    const g = rngFor("snap", name);
    return { name, rg, sizeGB, sku, incremental, sourceExists, created: addDays(ctx.world.latest, -ageAtLatest), life: ageAtLatest <= 2 ? { from: Math.max(0, ctx.weeks - 1), to: null } : { from: 0, to: null } };
  });
  out.az["Az-Report-Snapshots.ps1"] = snaps.filter((s) => s.created.getTime() <= runDate.getTime()).map((s) => {
    const rg = rgNamed(ctx, s.rg);
    const age = Math.max(0, daysBetween(runDate, s.created));
    return azRow(rg, {
      Name: s.name,
      ResourceGroup: rg.name.toUpperCase(),
      Location: rg.location,
      SizeGB: s.sizeGB,
      SkuName: s.sku,
      Incremental: s.incremental,
      CreatedUtc: s.created.toISOString().slice(0, 16).replace("T", " "),
      AgeDays: age,
      SourceExists: s.sourceExists,
      Status: age > 30 ? "STALE" : "RECENT"
    });
  });
  const avail = [
    { name: "avset-erp-prod-01", rg: "rg-erp-prod-weu-001" },
    { name: "avset-legacy-web", rg: "rg-webshop-prod-weu-001" }
  ].map((a) => ({ ...a, life: findingLife(rngFor("avset", a.name), ctx.weeks, 0.3, 0) }));
  out.kql["Availability-Set.kql"] = avail.filter((a) => present(a.life, w)).map((a) => {
    const rg = rgNamed(ctx, a.rg);
    const tags = tagsOf(rg);
    return {
      name: a.name,
      subscriptionId: rg.sub.id,
      Resource: armId(rg, "Microsoft.Compute", "availabilitySets", a.name),
      resourceGroup: rg.name.toLowerCase(),
      location: rg.location,
      tags: argTags(tags),
      Details: details(ctx, rg, "microsoft.compute/availabilitysets", a.name, {
        sku: { name: "Aligned" },
        properties: { platformFaultDomainCount: 2, platformUpdateDomainCount: 5, virtualMachines: [] }
      }, tags)
    };
  });
  const avdRg = rgNamed(ctx, "rg-avd-prod-weu-001");
  const pools = [
    { name: "hp-support-pooled-weu", type: "Pooled", lb: "BreadthFirst", max: 12, vm: true, app: "Desktop", hosts: ["vm-avd-sh-01", "vm-avd-sh-02", "vm-avd-sh-03", "vm-avd-sh-04"] },
    { name: "hp-finance-pooled-weu", type: "Pooled", lb: "DepthFirst", max: 8, vm: true, app: "Desktop", hosts: ["vm-avd-sh-05", "vm-avd-sh-06"] }
  ];
  const poolRows = pools.map((p) => ({
    HostPool: p.name,
    ResourceGroup: avdRg.name.toUpperCase(),
    Type: p.type,
    LoadBalancing: p.lb,
    MaxSessionLimit: p.max,
    ValidationEnv: false,
    StartVMOnConnect: p.vm,
    PreferredAppType: p.app
  }));
  const supportStaff = ctx.world.members.filter((m) => m.department === "Customer Support" && m.enabled);
  const hostRows = [], sessionRows = [];
  pools.forEach((p) => p.hosts.forEach((h, hi) => {
    const def = VMS.find((v) => v.name === h);
    const profile = def.then && w >= def.then.week ? def.then.profile : def.profile;
    const g = rngFor("avdhost", h, w);
    const power = profile === "dealloc" ? "Shutdown" : g.chance(0.06) ? "Unavailable" : "Available";
    const sessions = power === "Available" ? profile === "oversized" ? 0 : g.int(profile === "schedule" ? 0 : 1, 7) : 0;
    const status = power === "Available" && sessions > 0 ? "ACTIVE" : power === "Available" ? "AVAILABLE/IDLE" : power === "Unavailable" ? "UNAVAILABLE" : power;
    const fqdn = `${h}.ad.${ctx.world.tenantName.toLowerCase()}.local`;
    hostRows.push({
      HostPool: p.name,
      SessionHost: fqdn,
      PowerState: power,
      AllowNewSessions: power === "Available",
      AssignedUser: null,
      ActiveSessions: sessions,
      LastHeartbeat: addDays(runDate, 0).toISOString().replace(/T.*/, `T0${g.int(5, 6)}:${String(g.int(10, 58)).padStart(2, "0")}:${String(g.int(10, 58)).padStart(2, "0")}.000Z`),
      UpdateState: "Succeeded",
      OSVersion: "10.0.22631",
      AgentVersion: `1.0.${g.pick(["9103.2400", "9103.2400", "9202.1300"])}`,
      Status: status
    });
    for (let s = 0; s < sessions; s++) {
      const user = supportStaff[(hi * 7 + s * 3 + w) % Math.max(1, supportStaff.length)];
      if (!user) continue;
      sessionRows.push({
        HostPool: p.name,
        SessionHost: fqdn,
        UserPrincipal: user.upn,
        SessionState: g.chance(0.82) ? "Active" : "Disconnected",
        AppType: "Desktop",
        CreateTime: new Date(runDate.getTime() + 5 * 36e5 + g.int(0, 120) * 6e4).toISOString()
      });
    }
  }));
  out.az["Az-Report-AVD.ps1"] = [...poolRows, ...hostRows, ...sessionRows].map((r) => azRow(avdRg, r));
  void g0;
  void wobble;
  return out;
};
var compute_default = compute;

// scripts/demo/azure/web.ts
var iso = (d) => d.toISOString();
var PLANS = [
  { name: "asp-erp-prod-weu-01", rg: "rg-erp-prod-weu-001", tier: "PremiumV3", sku: "P2v3", workers: 2, apps: 3, cpu: [18, 42], mem: [44, 68] },
  { name: "asp-webshop-prod-weu-01", rg: "rg-webshop-prod-weu-001", tier: "PremiumV3", sku: "P1v3", workers: 3, apps: 4, cpu: [22, 55], mem: [48, 72] },
  { name: "asp-crm-prod-weu-01", rg: "rg-crm-prod-weu-001", tier: "Standard", sku: "S2", workers: 2, apps: 2, cpu: [9, 24], mem: [35, 52] },
  { name: "asp-hr-portal-prod-weu-01", rg: "rg-hr-portal-prod-weu-001", tier: "Standard", sku: "S1", workers: 1, apps: 1, cpu: [0.4, 1.8], mem: [3, 8] },
  { name: "asp-integration-prod-weu-01", rg: "rg-integration-prod-weu-001", tier: "ElasticPremium", sku: "EP1", workers: 1, apps: 5, cpu: [6, 22], mem: [20, 44] },
  { name: "asp-data-prod-weu-01", rg: "rg-data-platform-prod-weu-001", tier: "ElasticPremium", sku: "EP2", workers: 1, apps: 3, cpu: [10, 31], mem: [28, 50] },
  { name: "asp-erp-test-weu-01", rg: "rg-erp-test-weu-001", tier: "Basic", sku: "B2", workers: 1, apps: 2, cpu: [0.5, 2.4], mem: [8, 19] },
  { name: "asp-webshop-test-weu-01", rg: "rg-webshop-test-weu-001", tier: "Standard", sku: "S1", workers: 1, apps: 2, cpu: [1.5, 6], mem: [14, 30] },
  { name: "asp-crm-dev-weu-01", rg: "rg-crm-dev-weu-001", tier: "Basic", sku: "B1", workers: 1, apps: 1, cpu: [0, 0.4], mem: [2, 6] },
  // Plans without any app: the clean-up candidates the KQL query lists
  { name: "asp-devops-shared-weu-01", rg: "rg-devops-shared-weu-001", tier: "Basic", sku: "B1", workers: 1, apps: 0, cpu: [0, 0], mem: [0, 0] },
  { name: "asp-legacy-intranet-weu-01", rg: "rg-hr-portal-prod-weu-001", tier: "Standard", sku: "S1", workers: 1, apps: 0, cpu: [0, 0], mem: [0, 0] },
  { name: "asp-poc-iot-neu-01", rg: "rg-poc-iot-neu-001", tier: "Basic", sku: "B1", workers: 1, apps: 0, cpu: [0, 0], mem: [0, 0] },
  { name: "asp-hackathon-weu-01", rg: "rg-hackathon-q3-weu-001", tier: "PremiumV3", sku: "P1v3", workers: 1, apps: 0, cpu: [0, 0], mem: [0, 0] }
];
var WEBAPPS = [
  { name: "app-erp-portal-prod-weu-01", rg: "rg-erp-prod-weu-001", plan: "asp-erp-prod-weu-01", kind: "app", activity: "high" },
  { name: "app-erp-api-prod-weu-01", rg: "rg-erp-prod-weu-001", plan: "asp-erp-prod-weu-01", kind: "app", activity: "high" },
  { name: "app-erp-reporting-prod-weu-01", rg: "rg-erp-prod-weu-001", plan: "asp-erp-prod-weu-01", kind: "app,linux", activity: "low" },
  { name: "app-webshop-front-prod-weu-01", rg: "rg-webshop-prod-weu-001", plan: "asp-webshop-prod-weu-01", kind: "app,linux", activity: "high" },
  { name: "app-webshop-admin-prod-weu-01", rg: "rg-webshop-prod-weu-001", plan: "asp-webshop-prod-weu-01", kind: "app,linux", activity: "low" },
  { name: "app-webshop-api-prod-weu-01", rg: "rg-webshop-prod-weu-001", plan: "asp-webshop-prod-weu-01", kind: "app,linux", activity: "high" },
  { name: "app-webshop-img-prod-weu-01", rg: "rg-webshop-prod-weu-001", plan: "asp-webshop-prod-weu-01", kind: "app,linux", activity: "high" },
  { name: "app-crm-portal-prod-weu-01", rg: "rg-crm-prod-weu-001", plan: "asp-crm-prod-weu-01", kind: "app", activity: "high" },
  { name: "app-crm-connector-prod-weu-01", rg: "rg-crm-prod-weu-001", plan: "asp-crm-prod-weu-01", kind: "app", activity: "low" },
  { name: "app-hr-portal-prod-weu-01", rg: "rg-hr-portal-prod-weu-001", plan: "asp-hr-portal-prod-weu-01", kind: "app", activity: "low" },
  { name: "app-erp-portal-test-weu-01", rg: "rg-erp-test-weu-001", plan: "asp-erp-test-weu-01", kind: "app", activity: "low" },
  { name: "app-erp-api-test-weu-01", rg: "rg-erp-test-weu-001", plan: "asp-erp-test-weu-01", kind: "app", activity: "idle", state: "Stopped" },
  { name: "app-webshop-front-test-weu-01", rg: "rg-webshop-test-weu-001", plan: "asp-webshop-test-weu-01", kind: "app,linux", activity: "low" },
  { name: "app-webshop-canary-test-weu-01", rg: "rg-webshop-test-weu-001", plan: "asp-webshop-test-weu-01", kind: "app,linux", activity: "idle" },
  { name: "app-crm-portal-dev-weu-01", rg: "rg-crm-dev-weu-001", plan: "asp-crm-dev-weu-01", kind: "app", activity: "idle" }
];
var FUNCS = [
  { name: "func-int-orders-prod-weu-01", rg: "rg-integration-prod-weu-001", plan: "asp-integration-prod-weu-01", kind: "functionapp,linux", activity: "high" },
  { name: "func-int-invoices-prod-weu-01", rg: "rg-integration-prod-weu-001", plan: "asp-integration-prod-weu-01", kind: "functionapp,linux", activity: "high" },
  { name: "func-int-stock-prod-weu-01", rg: "rg-integration-prod-weu-001", plan: "asp-integration-prod-weu-01", kind: "functionapp", activity: "high" },
  { name: "func-int-notify-prod-weu-01", rg: "rg-integration-prod-weu-001", plan: "asp-integration-prod-weu-01", kind: "functionapp,linux", activity: "low" },
  { name: "func-int-legacy-sync-prod-weu-01", rg: "rg-integration-prod-weu-001", plan: "asp-integration-prod-weu-01", kind: "functionapp", activity: "idle" },
  { name: "func-dp-ingest-prod-weu-01", rg: "rg-data-platform-prod-weu-001", plan: "asp-data-prod-weu-01", kind: "functionapp,linux", activity: "high" },
  { name: "func-dp-transform-prod-weu-01", rg: "rg-data-platform-prod-weu-001", plan: "asp-data-prod-weu-01", kind: "functionapp,linux", activity: "high" },
  { name: "func-dp-export-prod-weu-01", rg: "rg-data-platform-prod-weu-001", plan: "asp-data-prod-weu-01", kind: "functionapp,linux", activity: "low" }
];
var LOGIC = [
  { name: "logic-orders-to-erp-prod", rg: "rg-integration-prod-weu-001", activity: "high" },
  { name: "logic-invoice-mailer-prod", rg: "rg-integration-prod-weu-001", activity: "high" },
  { name: "logic-crm-sync-prod", rg: "rg-crm-prod-weu-001", activity: "high" },
  { name: "logic-hr-onboarding-prod", rg: "rg-hr-portal-prod-weu-001", activity: "low" },
  { name: "logic-teams-alerts-prod", rg: "rg-monitoring-prod-weu-001", activity: "low" },
  { name: "logic-sftp-collector-prod", rg: "rg-integration-prod-weu-001", activity: "low" },
  { name: "logic-legacy-ftp-bridge", rg: "rg-integration-prod-weu-001", activity: "idle", state: "Disabled" },
  { name: "logic-poc-twitter-sentiment", rg: "rg-test-1", activity: "idle" }
];
var metricFor = (a, name, w, hi, lo) => {
  const g = rngFor("act", name, w);
  if (a === "high") return Math.round(wobble(g.int(hi[0], hi[1]), 0.12, name, w));
  if (a === "low") return g.int(lo[0], lo[1]);
  return g.chance(0.12) ? g.int(0, 3) : 0;
};
var web = (ctx, w) => {
  const out = empty();
  const runDate = ctx.world.runDates[w];
  const lifeOf = (key, resolved = 0.3) => findingLife(rngFor("life", key), ctx.weeks, resolved, 0);
  const planLife = (p) => p.apps === 0 ? lifeOf(p.name, 0.3) : stable();
  const plans = PLANS.filter((p) => present(planLife(p), w));
  out.az["Az-Report-AppServicePlan.ps1"] = plans.map((p) => {
    const rg = rgNamed(ctx, p.rg);
    const g = rngFor("plan", p.name, w);
    const cpu = p.apps === 0 ? 0 : round(wobble(g.float(p.cpu[0], p.cpu[1]), 0.1, p.name, w));
    const mem = p.apps === 0 ? 0 : round(wobble(g.float(p.mem[0], p.mem[1]), 0.06, p.name, w));
    const status = p.apps === 0 ? "EMPTY" : cpu > 5 || mem > 10 ? "ACTIVE" : cpu > 0 ? "LOW ACTIVITY" : "INACTIVE";
    return azRow(rg, {
      Name: p.name,
      ResourceGroup: rg.name,
      Location: rg.location,
      Sku: `${p.tier} (${p.sku})`,
      SkuName: p.sku,
      Workers: p.workers,
      HostedApps: p.apps,
      AvgCpuPct: cpu,
      AvgMemPct: mem,
      AvgDiskQueue: p.apps ? round(g.float(0, 0.6), 2) : 0,
      AvgHttpQueue: p.apps ? round(g.float(0, 1.4), 2) : 0,
      Status: status
    });
  });
  out.kql["App-Service-Plans.kql"] = plans.filter((p) => p.apps === 0).map((p) => {
    const rg = rgNamed(ctx, p.rg);
    const tags = tagsOf(rg);
    return {
      name: p.name,
      subscriptionId: rg.sub.id,
      Resource: armId(rg, "Microsoft.Web", "serverfarms", p.name),
      resourceGroup: rg.name.toLowerCase(),
      location: rg.location,
      Sku: p.sku,
      Tier: p.tier,
      tags: argTags(tags),
      Details: details(ctx, rg, "microsoft.web/serverfarms", p.name, {
        kind: "app",
        sku: { name: p.sku, tier: p.tier, size: p.sku, family: p.sku[0], capacity: p.workers },
        properties: { numberOfSites: 0, maximumNumberOfWorkers: 10, status: "Ready", provisioningState: "Succeeded", reserved: false, zoneRedundant: false }
      }, tags)
    };
  });
  out.az["Az-Report-WebAppServ.ps1"] = WEBAPPS.map((a) => {
    const rg = rgNamed(ctx, a.rg);
    const req = metricFor(a.activity, a.name, w, [3e4, 48e4], [120, 4200]);
    const err = a.activity === "high" ? Math.round(req * rngFor("e", a.name, w).float(4e-4, 4e-3, 4)) : 0;
    const status = req > 100 ? "ACTIVE" : req > 0 ? "LOW ACTIVITY" : "INACTIVE";
    return azRow(rg, {
      Name: a.name,
      State: a.state ?? "Running",
      ResourceGroup: rg.name,
      Kind: a.kind,
      Requests: req,
      CpuTimeSec: round(req * rngFor("c", a.name).float(4e-3, 0.02, 4), 1),
      Http5xx: err,
      LastModified: iso(addDays(ctx.world.latest, -rngFor("lm", a.name).int(3, 240))).replace(/\.\d{3}Z$/, ".000Z"),
      Status: status
    });
  });
  out.az["Az-Report-Functions.ps1"] = FUNCS.map((a) => {
    const rg = rgNamed(ctx, a.rg);
    const exec = metricFor(a.activity, a.name, w, [8e3, 26e4], [12, 90]);
    const reqs = a.activity === "idle" ? 0 : Math.round(exec * 0.3);
    const status = exec > 100 ? "ACTIVE" : exec > 0 || reqs > 0 ? "LOW ACTIVITY" : "INACTIVE";
    return azRow(rg, {
      Name: a.name,
      State: "Running",
      ResourceGroup: rg.name,
      Kind: a.kind,
      Executions: exec,
      ExecUnitsMBms: Math.round(exec * 138),
      HttpRequests: reqs,
      Http5xx: a.activity === "high" ? rngFor("f5", a.name, w).int(0, 9) : 0,
      LastModified: iso(addDays(ctx.world.latest, -rngFor("lm", a.name).int(5, 300))).replace(/\.\d{3}Z$/, ".000Z"),
      Status: status
    });
  });
  out.az["Az-Report-LogicApps.ps1"] = LOGIC.map((a) => {
    const rg = rgNamed(ctx, a.rg);
    const total = metricFor(a.activity, a.name, w, [900, 9e3], [4, 38]);
    const failed = a.activity === "high" ? Math.round(total * rngFor("lf", a.name, w).float(4e-3, 0.03, 4)) : a.activity === "low" ? rngFor("lf", a.name, w).int(0, 2) : 0;
    const status = total > 50 ? "ACTIVE" : total > 0 ? "LOW ACTIVITY" : "INACTIVE";
    return azRow(rg, {
      Name: a.name,
      State: a.state ?? "Enabled",
      ResourceGroup: rg.name,
      RunsSucceeded: total - failed,
      RunsFailed: failed,
      TotalRuns: total,
      TriggersFired: total,
      ActionsFailed: Math.round(failed * 1.4),
      LastModified: iso(addDays(ctx.world.latest, -rngFor("lm", a.name).int(8, 420))).replace(/\.\d{3}Z$/, ".000Z"),
      Status: status
    });
  });
  const jobs = [
    ["app-erp-api-prod-weu-01", "rg-erp-prod-weu-001", "ErpQueueProcessor", "Running", "Continuous", "dotnet ErpQueueProcessor.dll", true],
    ["app-erp-api-prod-weu-01", "rg-erp-prod-weu-001", "NightlyReconcile", "Stopped", "Triggered", "run.cmd", false],
    ["app-webshop-api-prod-weu-01", "rg-webshop-prod-weu-001", "CartAbandonmentMailer", "Running", "Continuous", "dotnet CartMailer.dll", true],
    ["app-webshop-api-prod-weu-01", "rg-webshop-prod-weu-001", "SitemapGenerator", "Stopped", "Triggered", "node generate.js", false],
    ["app-crm-connector-prod-weu-01", "rg-crm-prod-weu-001", "LegacyContactImport", "Stopped", "Triggered", "run.cmd", false],
    ["app-crm-portal-prod-weu-01", "rg-crm-prod-weu-001", "AuditExporter", "PendingRestart", "Continuous", "dotnet AuditExporter.dll", true],
    ["app-hr-portal-prod-weu-01", "rg-hr-portal-prod-weu-001", "PayrollFileWatcher", "Running", "Continuous", "dotnet PayrollWatcher.dll", true]
  ];
  out.az["Az-Report-WebJob.ps1"] = jobs.map(([app, rgName, job, st, type, cmd, sdk]) => {
    const rg = rgNamed(ctx, rgName);
    return azRow(rg, {
      AppService: app,
      ResourceGroup: rg.name,
      WebJobName: job,
      JobStatus: st,
      JobType: type,
      RunCommand: cmd,
      UsingSDK: sdk,
      DetailedStatus: st === "Running" ? "Running" : "",
      LogUrl: `https://${app}.scm.azurewebsites.net/vfs/data/jobs/${type.toLowerCase()}/${job}/job_log.txt`,
      Status: st === "Running" ? "ACTIVE" : st === "PendingRestart" ? "PENDING" : "STOPPED"
    });
  });
  const conns = [
    { name: "office365-1", display: "svc-integration@" + ctx.world.domain, api: "office365", status: "Connected", rg: "rg-integration-prod-weu-001" },
    { name: "sql-3", display: "sql-erp-prod-weu-01", api: "sql", status: "Connected", rg: "rg-integration-prod-weu-001" },
    { name: "azureblob-2", display: "sterpprodweu001", api: "azureblob", status: "Connected", rg: "rg-erp-prod-weu-001" },
    { name: "servicebus-1", display: "sb-azpilot-prod-weu", api: "servicebus", status: "Error", rg: "rg-integration-test-weu-001" },
    { name: "teams", display: "Microsoft Teams", api: "teams", status: "Error", rg: "rg-monitoring-prod-weu-001" },
    { name: "twitter", display: "twitter-sentiment-poc", api: "twitter", status: "Error", rg: "rg-test-1" },
    { name: "sharepointonline-2", display: "HR SharePoint site", api: "sharepointonline", status: "Connected", rg: "rg-hr-portal-prod-weu-001" }
  ].map((c) => ({ ...c, life: lifeOf("conn" + c.name, 0.25) }));
  out.kql["API-Connections.kql"] = conns.filter((c) => present(c.life, w)).map((c) => {
    const rg = rgNamed(ctx, c.rg);
    const tags = tagsOf(rg);
    return {
      name: c.name,
      displayName: c.display,
      apiType: c.api,
      status: c.status,
      subscriptionId: rg.sub.id,
      Resource: armId(rg, "Microsoft.Web", "connections", c.name),
      resourceGroup: rg.name.toLowerCase(),
      location: rg.location,
      tags: argTags(tags),
      Details: details(ctx, rg, "Microsoft.Web/connections", c.name, {
        kind: "V1",
        properties: { displayName: c.display, api: { name: c.api, displayName: c.api, type: "Microsoft.Web/locations/managedApis" }, statuses: [{ status: c.status }], testLinks: [] }
      }, tags)
    };
  });
  const certs = [
    { name: "cert-webshop-legacy-2024", rg: "rg-webshop-prod-weu-001", subject: "shop-old.azpilot-demo.example", expiredDaysAgo: 214 },
    { name: "cert-intranet-2025", rg: "rg-hr-portal-prod-weu-001", subject: "intranet.azpilot-demo.example", expiredDaysAgo: 41 },
    { name: "cert-crm-sandbox", rg: "rg-crm-dev-weu-001", subject: "crm-dev.azpilot-demo.example", expiredDaysAgo: 9 }
  ].map((c) => ({ ...c, life: lifeOf("cert" + c.name, 0.34) }));
  out.kql["Certificates.kql"] = certs.filter((c) => present(c.life, w)).map((c) => {
    const rg = rgNamed(ctx, c.rg);
    const g = rngFor("cert", c.name);
    const expires = addDays(ctx.world.latest, -c.expiredDaysAgo);
    return {
      name: c.name,
      subscriptionId: rg.sub.id,
      Resource: armId(rg, "Microsoft.Web", "certificates", c.name),
      resourceGroup: rg.name.toLowerCase(),
      location: rg.location,
      Details: details(ctx, rg, "microsoft.web/certificates", c.name, {
        properties: {
          subjectName: c.subject,
          hostNames: [c.subject],
          issuer: g.pick(["Let's Encrypt R10", "DigiCert Global G2 TLS RSA SHA256 2020 CA1", "Sectigo RSA Domain Validation Secure Server CA"]),
          thumbprint: g.hex(40).toUpperCase(),
          issueDate: iso(addDays(expires, -365)),
          expirationDate: iso(expires),
          valid: false,
          provisioningState: "Succeeded"
        }
      }, tagsOf(rg))
    };
  });
  void runDate;
  return out;
};
var web_default = web;

// scripts/demo/azure/data.ts
var lifeFor = (ctx, key, resolved, added = 0) => findingLife(rngFor("life", key), ctx.weeks, resolved, added);
var STORAGE = [
  { name: "sterpprodweu001", rg: "rg-erp-prod-weu-001", sku: "Standard_GRS", kind: "StorageV2", tier: "Hot", act: "high", usedGB: 842, env: "Production", pna: "Disabled" },
  { name: "sterpbackupprodweu001", rg: "rg-erp-prod-weu-001", sku: "Standard_GRS", kind: "StorageV2", tier: "Cool", act: "low", usedGB: 3120, env: "Production", pna: "Disabled" },
  { name: "stwebshopprodweu001", rg: "rg-webshop-prod-weu-001", sku: "Standard_RAGRS", kind: "StorageV2", tier: "Hot", act: "high", usedGB: 1480, env: "Production", pna: "Enabled" },
  { name: "stwebshopcdnprodweu001", rg: "rg-webshop-prod-weu-001", sku: "Standard_RAGRS", kind: "StorageV2", tier: "Hot", act: "high", usedGB: 612, env: "Production", pna: "Enabled" },
  { name: "stcrmprodweu001", rg: "rg-crm-prod-weu-001", sku: "Standard_ZRS", kind: "StorageV2", tier: "Hot", act: "high", usedGB: 214, env: "Production", pna: "Disabled" },
  { name: "stdpdatalakeprodweu001", rg: "rg-data-platform-prod-weu-001", sku: "Standard_GRS", kind: "StorageV2", tier: "Hot", act: "high", usedGB: 18400, env: "Production", pna: "Disabled" },
  { name: "stdprawprodweu001", rg: "rg-data-platform-prod-weu-001", sku: "Standard_LRS", kind: "StorageV2", tier: "Cool", act: "low", usedGB: 9250, env: "Production", pna: "Not set" },
  { name: "sthrprodweu001", rg: "rg-hr-portal-prod-weu-001", sku: "Standard_LRS", kind: "StorageV2", tier: "Hot", act: "low", usedGB: 38, env: "Production", pna: "Disabled" },
  { name: "stmonlogsprodweu001", rg: "rg-monitoring-prod-weu-001", sku: "Standard_LRS", kind: "StorageV2", tier: "Cool", act: "high", usedGB: 2260, env: "Production", pna: "Not set" },
  { name: "stdiagprodweu001", rg: "rg-monitoring-prod-weu-001", sku: "Standard_LRS", kind: "StorageV2", tier: "Hot", act: "high", usedGB: 71, env: "Production", pna: "Enabled" },
  { name: "stintegrationprodweu001", rg: "rg-integration-prod-weu-001", sku: "Standard_GRS", kind: "StorageV2", tier: "Hot", act: "high", usedGB: 96, env: "Production", pna: "Disabled" },
  { name: "stavdprofilesprodweu001", rg: "rg-avd-prod-weu-001", sku: "Premium_LRS", kind: "FileStorage", tier: "Premium", act: "high", usedGB: 740, env: "Production", pna: "Disabled" },
  { name: "stbackupexportprodweu001", rg: "rg-backup-prod-weu-001", sku: "Standard_GRS", kind: "StorageV2", tier: "Cool", act: "low", usedGB: 520, env: "Production", pna: "Disabled" },
  { name: "sterptestweu001", rg: "rg-erp-test-weu-001", sku: "Standard_GRS", kind: "StorageV2", tier: "Hot", act: "low", usedGB: 120, env: "Staging", pna: "Enabled" },
  { name: "stwebshoptestweu001", rg: "rg-webshop-test-weu-001", sku: "Standard_RAGRS", kind: "StorageV2", tier: "Hot", act: "low", usedGB: 64, env: "Staging", pna: "Enabled" },
  { name: "stcrmdevweu001", rg: "rg-crm-dev-weu-001", sku: "Standard_GRS", kind: "StorageV2", tier: "Hot", act: "idle", usedGB: 12, env: "Development", pna: "Not set" },
  { name: "stdpdevweu001", rg: "rg-data-platform-dev-weu-001", sku: "Standard_GRS", kind: "StorageV2", tier: "Hot", act: "low", usedGB: 410, env: "Development", pna: "Enabled" },
  { name: "stdevopsartifactsweu001", rg: "rg-devops-shared-weu-001", sku: "Standard_LRS", kind: "StorageV2", tier: "Hot", act: "high", usedGB: 188, env: "Shared", pna: "Enabled" },
  { name: "stintegrationtestweu001", rg: "rg-integration-test-weu-001", sku: "Standard_RAGRS", kind: "StorageV2", tier: "Hot", act: "idle", usedGB: 8, env: "Staging", pna: "Not set" },
  { name: "stiotpocneu001", rg: "rg-poc-iot-neu-001", sku: "Standard_GRS", kind: "StorageV2", tier: "Hot", act: "idle", usedGB: 4, env: "Development", pna: "Enabled" },
  { name: "stmigtestweu001", rg: "rg-temp-migration-test", sku: "Standard_GRS", kind: "StorageV2", tier: "Hot", act: "idle", usedGB: 1950, pna: "Enabled" },
  { name: "cs210032002e4f1a7b9", rg: "cloud-shell-storage-westeurope", sku: "Standard_LRS", kind: "StorageV2", tier: "Hot", act: "low", usedGB: 6, pna: "Enabled" },
  { name: "stlegacyexport001", rg: "rg-webshop-prod-weu-001", sku: "Standard_GRS", kind: "BlobStorage", tier: "Cool", act: "idle", usedGB: 310, env: "Production", pna: "Enabled" },
  { name: "sthackathonweu001", rg: "rg-hackathon-q3-weu-001", sku: "Standard_GRS", kind: "StorageV2", tier: "Hot", act: "idle", usedGB: 22, env: "Sandbox", pna: "Enabled" }
];
var DEV_PATTERNS = ["dev", "test", "tst", "qa", "sandbox", "sbx", "demo", "poc", "stage", "stg", "nonprod", "non-prod"];
var looksDev = (...hay) => hay.some((h) => h && DEV_PATTERNS.some((p) => h.toLowerCase().includes(p)));
var redundancyOf = (sku) => ({ Standard_LRS: "LRS", Premium_LRS: "LRS", Standard_GRS: "GRS", Standard_RAGRS: "RA-GRS", Standard_ZRS: "ZRS", Standard_GZRS: "GZRS" })[sku] ?? sku;
var VAULTS = [
  { name: "kv-erp-prod-weu-01", rg: "rg-erp-prod-weu-001", act: "high", pna: "Disabled" },
  { name: "kv-webshop-prod-weu-01", rg: "rg-webshop-prod-weu-001", act: "high", pna: "Enabled" },
  { name: "kv-crm-prod-weu-01", rg: "rg-crm-prod-weu-001", act: "high", pna: "Disabled" },
  { name: "kv-data-prod-weu-01", rg: "rg-data-platform-prod-weu-001", act: "high", pna: "Disabled" },
  { name: "kv-hr-prod-weu-01", rg: "rg-hr-portal-prod-weu-001", act: "low", pna: "Disabled" },
  { name: "kv-shared-prod-weu-01", rg: "rg-security-prod-weu-001", act: "high", pna: "Not set" },
  { name: "kv-erp-test-weu-01", rg: "rg-erp-test-weu-001", act: "low", pna: "Enabled" },
  { name: "kv-crm-dev-weu-01", rg: "rg-crm-dev-weu-001", act: "idle", pna: "Enabled" },
  { name: "kv-devops-weu-01", rg: "rg-devops-shared-weu-001", act: "low", pna: "Enabled" },
  { name: "kv-poc-iot-neu-01", rg: "rg-poc-iot-neu-001", act: "idle", pna: "Not set" }
];
var DBS = [
  { server: "sql-erp-prod-weu-01", db: "sqldb-erp-main", rg: "rg-erp-prod-weu-001", edition: "GeneralPurpose", objective: "GP_Gen5_4", maxGB: 512, act: "busy" },
  { server: "sql-erp-prod-weu-01", db: "sqldb-erp-reporting", rg: "rg-erp-prod-weu-001", edition: "GeneralPurpose", objective: "GP_Gen5_2", maxGB: 256, act: "quiet" },
  { server: "sql-erp-prod-weu-01", db: "sqldb-erp-archive", rg: "rg-erp-prod-weu-001", edition: "Standard", objective: "S3", maxGB: 250, act: "quiet" },
  { server: "sql-webshop-prod-weu-01", db: "sqldb-webshop", rg: "rg-webshop-prod-weu-001", edition: "Premium", objective: "P1", maxGB: 500, act: "busy" },
  { server: "sql-webshop-prod-weu-01", db: "sqldb-webshop-catalog", rg: "rg-webshop-prod-weu-001", edition: "Standard", objective: "S3", maxGB: 250, act: "normal" },
  { server: "sql-webshop-prod-weu-01", db: "sqldb-webshop-sessions", rg: "rg-webshop-prod-weu-001", edition: "Standard", objective: "S2", maxGB: 250, act: "normal" },
  { server: "sql-crm-prod-weu-01", db: "sqldb-crm", rg: "rg-crm-prod-weu-001", edition: "GeneralPurpose", objective: "GP_Gen5_2", maxGB: 256, act: "normal" },
  { server: "sql-hr-portal-prod-weu-01", db: "sqldb-hr", rg: "rg-hr-portal-prod-weu-001", edition: "Standard", objective: "S0", maxGB: 250, act: "normal" },
  { server: "sql-erp-test-weu-01", db: "sqldb-erp-test", rg: "rg-erp-test-weu-001", edition: "Standard", objective: "S2", maxGB: 250, act: "quiet" },
  { server: "sql-webshop-test-weu-01", db: "sqldb-webshop-test", rg: "rg-webshop-test-weu-001", edition: "Standard", objective: "S1", maxGB: 250, act: "quiet" },
  { server: "sql-crm-dev-weu-01", db: "sqldb-crm-dev", rg: "rg-crm-dev-weu-001", edition: "Basic", objective: "Basic", maxGB: 2, act: "idle" },
  { server: "sql-dp-dev-weu-01", db: "sqldb-dp-scratch", rg: "rg-data-platform-dev-weu-001", edition: "GeneralPurpose", objective: "GP_Gen5_2", maxGB: 128, act: "idle" }
];
var dbStatus = (conns, dtu) => conns === 0 ? "IDLE" : dtu !== null && dtu < 6 ? "OVER-PROVISIONED" : "ACTIVE";
var data = (ctx, w) => {
  const out = empty();
  const accounts = STORAGE.filter((s) => present(s.name === "sthackathonweu001" ? lifeFor(ctx, s.name, 0.4) : stable(), w));
  out.az["Az-Report-StorageAccs.ps1"] = accounts.map((s) => {
    const rg = rgNamed(ctx, s.rg);
    const g = rngFor("st", s.name, w);
    const txn = s.act === "high" ? Math.round(wobble(g.int(4e5, 9e6), 0.1, s.name, w)) : s.act === "low" ? g.int(120, 4e4) : g.chance(0.2) ? g.int(0, 12) : 0;
    const gb = (n) => round(n, 2);
    return azRow(rg, {
      Name: s.name,
      ResourceGroup: rg.name,
      Transactions: txn,
      IngressGB: s.act === "high" ? gb(g.float(2, 140, 2)) : gb(g.float(0, 3, 2)),
      EgressGB: s.act === "high" ? gb(g.float(4, 380, 2)) : gb(g.float(0, 4, 2)),
      UsedCapacityGB: round(wobble(s.usedGB, 0.015, s.name, w), 2),
      Status: txn > 1e3 ? "ACTIVE" : txn > 0 ? "LOW ACTIVITY" : "INACTIVE"
    });
  });
  out.az["Az-Report-StorageRedundancy.ps1"] = accounts.map((s) => {
    const rg = rgNamed(ctx, s.rg);
    const red = redundancyOf(s.sku);
    const geo = ["GRS", "RA-GRS", "GZRS"].includes(red);
    const dev = looksDev(s.name, rg.name, s.env);
    return azRow(rg, {
      Name: s.name,
      ResourceGroup: rg.name,
      Location: rg.location,
      SkuName: s.sku,
      Redundancy: red,
      Kind: s.kind,
      AccessTier: s.tier === "Premium" ? null : s.tier,
      EnvironmentTag: s.env ?? null,
      LooksDevTest: dev,
      UsedCapacityGB: round(wobble(s.usedGB, 0.015, s.name, w), 2),
      Status: geo && dev ? "OVER-REDUNDANT" : geo ? "GEO-REDUNDANT" : "OK"
    });
  });
  out.az["Az-Report-KeyVault.ps1"] = VAULTS.map((v) => {
    const rg = rgNamed(ctx, v.rg);
    const g = rngFor("kv", v.name, w);
    const hits = v.act === "high" ? Math.round(wobble(g.int(8e3, 16e4), 0.1, v.name, w)) : v.act === "low" ? g.int(3, 90) : 0;
    return azRow(rg, {
      Name: v.name,
      ResourceGroup: rg.name,
      ApiHits: hits,
      AvailabilityPct: hits ? 100 : null,
      CapacityPct: hits ? round(g.float(0.01, 2.2, 2), 2) : null,
      Status: hits > 100 ? "ACTIVE" : hits > 0 ? "LOW ACTIVITY" : "INACTIVE"
    });
  });
  const exposedLife = (key) => lifeFor(ctx, "pna" + key, 0.22, 0.1);
  const pnaRows = [
    ...accounts.map((s) => ({ name: s.name, rg: s.rg, type: "microsoft.storage/storageaccounts", pna: s.pna, sku: s.sku })),
    ...VAULTS.map((v) => ({ name: v.name, rg: v.rg, type: "microsoft.keyvault/vaults", pna: v.pna, sku: "standard" }))
  ].filter((r) => r.pna !== "Disabled" && present(exposedLife(r.name), w));
  out.kql["Public-Network-Access-Enabled.kql"] = pnaRows.sort((a, b) => a.rg.localeCompare(b.rg) || a.type.localeCompare(b.type) || a.name.localeCompare(b.name)).map((r) => {
    const rg = rgNamed(ctx, r.rg);
    return { subscriptionId: rg.sub.id, resourceGroup: rg.name.toLowerCase(), name: r.name, type: r.type, location: rg.location, pna: r.pna === "Enabled" ? "Enabled" : "Not set / default", sku: r.sku };
  });
  out.az["Az-Report-SQLDatabase.ps1"] = DBS.map((d) => {
    const rg = rgNamed(ctx, d.rg);
    const g = rngFor("sql", d.server, d.db, w);
    const conns = d.act === "idle" ? 0 : d.act === "busy" ? Math.round(wobble(g.int(18e5, 9e6), 0.1, d.db, w)) : d.act === "normal" ? g.int(6e4, 9e5) : g.int(900, 4e4);
    const dtu = d.act === "idle" ? null : d.act === "busy" ? round(g.float(38, 71)) : d.act === "normal" ? round(g.float(14, 40)) : round(g.float(1.2, 5.4));
    return azRow(rg, {
      Server: d.server,
      Database: d.db,
      ResourceGroup: rg.name,
      Location: rg.location,
      Edition: d.edition,
      ServiceObjective: d.objective,
      MaxSizeGB: d.maxGB,
      AvgDtuOrCpuPct: dtu,
      Connections30d: conns,
      StoragePct: round(g.float(8, 71)),
      Status: dbStatus(conns, dtu)
    });
  });
  const pools = [
    { name: "epool-data-dev-01", server: "sql-dp-dev-weu-01", rg: "rg-data-platform-dev-weu-001" },
    { name: "epool-legacy-prod", server: "sql-erp-prod-weu-01", rg: "rg-erp-prod-weu-001" }
  ].map((p) => ({ ...p, life: lifeFor(ctx, "pool" + p.name, 0.3) }));
  out.kql["SQL-elastic-pool.kql"] = pools.filter((p) => present(p.life, w)).map((p) => {
    const rg = rgNamed(ctx, p.rg);
    const tags = tagsOf(rg);
    const id = armId(rg, "Microsoft.Sql", `servers/${p.server}/elasticPools`, p.name);
    return {
      name: p.name,
      Resource: id,
      resourceGroup: rg.name.toLowerCase(),
      location: rg.location,
      subscriptionId: rg.sub.id,
      tags: JSON.stringify(tags),
      Details: JSON.stringify(details(ctx, rg, "microsoft.sql/servers/elasticpools", p.name, {
        sku: { name: "GP_Gen5", tier: "GeneralPurpose", family: "Gen5", capacity: 2 },
        properties: { state: "Ready", maxSizeBytes: 274877906944, perDatabaseSettings: { minCapacity: 0, maxCapacity: 2 }, zoneRedundant: false }
      }, tags))
    };
  });
  const MYSQL = [["mysql-webshop-prod-weu-01", "rg-webshop-prod-weu-001", "high"], ["mysql-crm-prod-weu-01", "rg-crm-prod-weu-001", "low"], ["mysql-wp-intranet-weu-01", "rg-hr-portal-prod-weu-001", "idle"]];
  out.az["Az-Report-MySQL.ps1"] = MYSQL.map(([name, rgName, act]) => {
    const rg = rgNamed(ctx, rgName);
    const g = rngFor("mysql", name, w);
    const conns = act === "high" ? g.int(18e4, 9e5) : act === "low" ? g.int(40, 900) : 0;
    const queries = act === "high" ? g.int(2e7, 9e7) : act === "low" ? g.int(300, 4e4) : 0;
    return azRow(rg, {
      Name: name,
      ResourceGroup: rg.name,
      TotalConns: conns,
      AbortedConns: Math.round(conns * g.float(1e-3, 0.02, 4)),
      Queries: queries,
      AvgCpuPct: act === "idle" ? 0.4 : round(g.float(act === "high" ? 14 : 1, act === "high" ? 48 : 5)),
      AvgMemPct: round(g.float(22, 61)),
      StoragePct: round(g.float(9, 54)),
      IngressMB: round(queries / 9e4, 1),
      EgressMB: round(queries / 18e3, 1),
      Status: queries > 1e3 || conns > 100 ? "ACTIVE" : queries > 0 || conns > 0 ? "LOW ACTIVITY" : "INACTIVE"
    });
  });
  const COSMOS = [["cosmos-webshop-prod-weu", "rg-webshop-prod-weu-001", "high", 84], ["cosmos-iot-poc-neu", "rg-poc-iot-neu-001", "idle", 0.3], ["cosmos-crm-events-weu", "rg-crm-prod-weu-001", "low", 6], ["cosmos-dp-catalog-weu", "rg-data-platform-prod-weu-001", "high", 41]];
  out.az["Az-Report-CosmosDB.ps1"] = COSMOS.map(([name, rgName, act, gb]) => {
    const rg = rgNamed(ctx, rgName);
    const g = rngFor("cosmos", name, w);
    const reqs = act === "high" ? Math.round(wobble(g.int(2e6, 4e7), 0.1, name, w)) : act === "low" ? g.int(40, 900) : 0;
    return azRow(rg, {
      Name: name,
      ResourceGroup: rg.name,
      TotalRequests: reqs,
      TotalRUs: Math.round(reqs * g.float(4.8, 6.2)),
      Throttled429: act === "high" ? g.int(0, 220) : 0,
      DocumentCount: Math.round(gb * g.int(9e5, 14e5)),
      DataSizeGB: round(wobble(gb, 0.02, name, w), 2),
      Status: reqs > 1e3 ? "ACTIVE" : reqs > 0 ? "LOW ACTIVITY" : "INACTIVE"
    });
  });
  void argTags;
  return out;
};
var data_default = data;

// scripts/demo/azure/network.ts
var lifeFor2 = (ctx, key, resolved = 0.25, added = 0.15) => findingLife(rngFor("life", key), ctx.weeks, resolved, added);
var NSGS = [
  { name: "nsg-hub-snet-mgmt-weu", rg: "rg-hub-network-prod-weu-001", subnets: ["snet-mgmt"], nics: 3, inbound: 4, outbound: 1, flow: "stmonlogsprodweu001" },
  { name: "nsg-hub-snet-jump-weu", rg: "rg-hub-network-prod-weu-001", subnets: ["snet-jump"], nics: 1, inbound: 3, outbound: 0, flow: "stmonlogsprodweu001", exposed: [{ rule: "Allow-RDP-Any", priority: 310, port: "3389", src: "*" }] },
  { name: "nsg-erp-snet-app-weu", rg: "rg-erp-prod-weu-001", subnets: ["snet-erp-app"], nics: 3, inbound: 5, outbound: 2, flow: "stmonlogsprodweu001" },
  { name: "nsg-erp-snet-db-weu", rg: "rg-erp-prod-weu-001", subnets: ["snet-erp-db"], nics: 1, inbound: 3, outbound: 1, flow: "stmonlogsprodweu001" },
  { name: "nsg-erp-test-snet-app-weu", rg: "rg-erp-test-weu-001", subnets: ["snet-erp-test"], nics: 2, inbound: 3, outbound: 0, flow: null },
  { name: "nsg-erp-dev-vm-weu", rg: "rg-erp-dev-weu-001", subnets: [], nics: 1, inbound: 2, outbound: 0, flow: null, exposed: [{ rule: "SSH-from-internet", priority: 1e3, port: "22", src: "Internet" }] },
  { name: "nsg-crm-snet-web-weu", rg: "rg-crm-prod-weu-001", subnets: ["snet-crm-web"], nics: 2, inbound: 4, outbound: 0, flow: "stmonlogsprodweu001" },
  { name: "nsg-crm-snet-db-weu", rg: "rg-crm-prod-weu-001", subnets: ["snet-crm-db"], nics: 1, inbound: 2, outbound: 1, flow: "stmonlogsprodweu001" },
  { name: "nsg-crm-dev-vm-weu", rg: "rg-crm-dev-weu-001", subnets: [], nics: 1, inbound: 1, outbound: 0, flow: null },
  { name: "nsg-dp-snet-compute-weu", rg: "rg-data-platform-prod-weu-001", subnets: ["snet-dp-compute"], nics: 2, inbound: 3, outbound: 1, flow: "stmonlogsprodweu001" },
  { name: "nsg-avd-snet-hosts-weu", rg: "rg-avd-prod-weu-001", subnets: ["snet-avd-hosts"], nics: 6, inbound: 2, outbound: 2, flow: "stmonlogsprodweu001" },
  { name: "nsg-devops-snet-agents-weu", rg: "rg-devops-shared-weu-001", subnets: ["snet-agents"], nics: 3, inbound: 1, outbound: 0, flow: null },
  { name: "nsg-agw-webshop-weu", rg: "rg-webshop-prod-weu-001", subnets: ["snet-agw"], nics: 0, inbound: 4, outbound: 0, flow: "stmonlogsprodweu001" },
  { name: "nsg-pe-snet-weu", rg: "rg-hub-network-prod-weu-001", subnets: ["snet-private-endpoints"], nics: 0, inbound: 0, outbound: 0, flow: null },
  { name: "nsg-mon-snet-weu", rg: "rg-monitoring-prod-weu-001", subnets: ["snet-mon"], nics: 1, inbound: 2, outbound: 0, flow: null },
  // Orphaned: attached to nothing
  { name: "nsg-old-web-weu", rg: "rg-webshop-prod-weu-001", subnets: [], nics: 0, inbound: 3, outbound: 0, flow: null, orphan: true },
  { name: "nsg-poc-iot-neu-01", rg: "rg-poc-iot-neu-001", subnets: [], nics: 0, inbound: 2, outbound: 1, flow: null, orphan: true },
  { name: "nsg-migration-test", rg: "rg-temp-migration-test", subnets: [], nics: 0, inbound: 1, outbound: 0, flow: null, orphan: true, exposed: [{ rule: "Allow-All-Inbound", priority: 100, port: "*", src: "*" }] },
  { name: "nsg-sandbox-old", rg: "rg-test-1", subnets: [], nics: 0, inbound: 0, outbound: 0, flow: null, orphan: true }
];
var PIPS = [
  { name: "pip-agw-webshop-prod-weu-01", rg: "rg-webshop-prod-weu-001", sku: "Standard", alloc: "Static", to: "Application Gateway: agw-webshop-prod-weu-01", traffic: "high" },
  { name: "pip-vpng-hub-prod-weu-01", rg: "rg-hub-network-prod-weu-001", sku: "Standard", alloc: "Static", to: "VPN Gateway: vpng-hub-prod-weu-01", traffic: "high" },
  { name: "pip-vpng-legacy-site-neu-01", rg: "rg-hub-network-prod-neu-001", sku: "Standard", alloc: "Static", to: "VPN Gateway: vpng-legacy-site-neu-01", traffic: "none" },
  { name: "pip-lb-crm-prod-weu-01", rg: "rg-crm-prod-weu-001", sku: "Standard", alloc: "Static", to: "Load Balancer: lb-crm-prod-weu-01", traffic: "high" },
  { name: "pip-hub-jump-weu-01", rg: "rg-hub-network-prod-weu-001", sku: "Standard", alloc: "Static", to: "NIC: nic-vm-hub-jump-01-01", traffic: "low" },
  { name: "pip-erp-dev-vm-weu-01", rg: "rg-erp-dev-weu-001", sku: "Basic", alloc: "Dynamic", to: "NIC: nic-vm-erp-dev-01-01", traffic: "none" },
  { name: "pip-fw-hub-prod-weu-01", rg: "rg-hub-network-prod-weu-001", sku: "Standard", alloc: "Static", to: "Azure Firewall: afw-hub-prod-weu-01", traffic: "high" },
  { name: "pip-natgw-integration-weu-01", rg: "rg-integration-prod-weu-001", sku: "Standard", alloc: "Static", to: "NAT Gateway: natgw-integration-weu-01", traffic: "high" },
  // Not attached to anything
  { name: "pip-old-web-weu-01", rg: "rg-webshop-prod-weu-001", sku: "Standard", alloc: "Static", to: "UNASSIGNED", traffic: "none" },
  { name: "pip-poc-iot-neu-01", rg: "rg-poc-iot-neu-001", sku: "Standard", alloc: "Static", to: "UNASSIGNED", traffic: "none" },
  { name: "pip-migration-test-01", rg: "rg-temp-migration-test", sku: "Basic", alloc: "Dynamic", to: "UNASSIGNED", traffic: "none" },
  { name: "pip-sandbox-test-01", rg: "rg-test-1", sku: "Basic", alloc: "Dynamic", to: "UNASSIGNED", traffic: "none" },
  { name: "pip-hackathon-gpu-01", rg: "rg-hackathon-q3-weu-001", sku: "Standard", alloc: "Static", to: "UNASSIGNED", traffic: "none" }
];
var SPOKE = { erp: "10.20.1", crm: "10.20.2", dp: "10.20.3", hub: "10.10.1", avd: "10.30.1", devops: "10.40.1", mon: "10.10.4", int: "10.20.5", mig: "10.50.1" };
var privateIp = (vm, i) => `${SPOKE[vm.split("-")[1]] ?? "10.60.1"}.${4 + i}`;
var publicIp = (name) => {
  const g = rngFor("pubip", name);
  return `${g.pick([20, 51, 52, 40, 4, 13, 20, 74])}.${g.int(40, 250)}.${g.int(1, 254)}.${g.int(2, 250)}`;
};
var network = (ctx, w) => {
  const out = empty();
  const orphanLife = (key, resolved = 0.28, added = 0.18) => lifeFor2(ctx, key, resolved, added);
  const nsgs = NSGS.filter((n) => !n.orphan || present(orphanLife(n.name), w));
  out.az["Az-Report-NSG.ps1"] = nsgs.map((n) => {
    const rg = rgNamed(ctx, n.rg);
    const custom = n.inbound + n.outbound;
    return azRow(rg, {
      Name: n.name,
      ResourceGroup: rg.name,
      Subnets: n.subnets.join(", "),
      SubnetCount: n.subnets.length,
      NICCount: n.nics,
      InboundRules: n.inbound,
      OutboundRules: n.outbound,
      CustomRules: custom,
      FlowLogs: !!n.flow,
      FlowLogStorage: n.flow,
      Status: n.subnets.length === 0 && n.nics === 0 ? "ORPHANED" : custom === 0 ? "DEFAULT ONLY" : "IN USE"
    });
  });
  out.kql["Network-Security-Groups.kql"] = nsgs.filter((n) => n.subnets.length === 0 && n.nics === 0).map((n) => {
    const rg = rgNamed(ctx, n.rg);
    const tags = tagsOf(rg);
    return {
      name: n.name,
      subscriptionId: rg.sub.id,
      Resource: armId(rg, "Microsoft.Network", "networkSecurityGroups", n.name),
      resourceGroup: rg.name.toLowerCase(),
      location: rg.location,
      tags: argTags(tags),
      Details: details(ctx, rg, "microsoft.network/networksecuritygroups", n.name, { properties: { provisioningState: "Succeeded", securityRules: [], defaultSecurityRules: [] } }, tags)
    };
  });
  out.kql["Exposed-Internet-Ports.kql"] = nsgs.flatMap((n) => (n.exposed ?? []).map((e) => ({ n, e }))).map(({ n, e }) => {
    const rg = rgNamed(ctx, n.rg);
    return { subscriptionId: rg.sub.id, resourceGroup: rg.name.toLowerCase(), nsg: n.name, ruleName: e.rule, priority: e.priority, sourceSingle: e.src, sourceMany: [], portSingle: e.port, portMany: [] };
  }).sort((a, b) => a.subscriptionId.localeCompare(b.subscriptionId) || a.resourceGroup.localeCompare(b.resourceGroup) || a.nsg.localeCompare(b.nsg));
  const nicRows = VMS.map((vm, i) => {
    const rg = rgNamed(ctx, vm.rg);
    const profile = vmProfileAt(vm, w);
    const g = rngFor("nic", vm.name, w);
    const gb = profile === "dealloc" ? 0 : profile === "inactive" ? g.float(0, 0.01, 3) : profile === "oversized" ? g.float(0.4, 6) : g.float(3, 240);
    const hasPip = PIPS.some((p) => p.to === `NIC: nic-${vm.name}-01`);
    const traffic = round(gb, 2);
    return azRow(rg, {
      NicName: `nic-${vm.name}-01`,
      ResourceGroup: rg.name.toUpperCase(),
      AttachedTo: `VM: ${vm.name}`,
      PrivateIPs: privateIp(vm.name, i % 40),
      HasPublicIP: hasPip,
      TrafficInGB: traffic,
      TrafficOutGB: round(traffic * g.float(0.4, 1.6), 2),
      Status: traffic > 0.01 || g.chance(0) ? "ACTIVE" : "INACTIVE"
    });
  });
  const orphanNics = [
    { name: "nic-vm-erp-app-old-01-01", rg: "rg-erp-prod-weu-001" },
    { name: "nic-vm-crm-web-03-01", rg: "rg-crm-prod-weu-001" },
    { name: "nic-vm-old-web-01-01", rg: "rg-webshop-prod-weu-001" },
    { name: "nic-vm-old-web-02-01", rg: "rg-webshop-prod-weu-001" },
    { name: "nic-vm-dp-poc-01-01", rg: "rg-data-platform-dev-weu-001" },
    { name: "nic-hackathon-gpu-01", rg: "rg-hackathon-q3-weu-001" }
  ].map((n) => ({ ...n, life: orphanLife("nic" + n.name, 0.3, 0.1) })).filter((n) => present(n.life, w));
  orphanNics.forEach((n, i) => {
    const rg = rgNamed(ctx, n.rg);
    nicRows.push(azRow(rg, { NicName: n.name, ResourceGroup: rg.name.toUpperCase(), AttachedTo: "ORPHANED", PrivateIPs: `10.${20 + i % 3}.${9 + i}.${5 + i}`, HasPublicIP: false, TrafficInGB: 0, TrafficOutGB: 0, Status: "ORPHANED" }));
  });
  out.kql["Network-Interfaces.kql"] = orphanNics.map((n) => {
    const rg = rgNamed(ctx, n.rg);
    const tags = tagsOf(rg);
    return {
      name: n.name,
      subscriptionId: rg.sub.id,
      Resource: armId(rg, "Microsoft.Network", "networkInterfaces", n.name),
      resourceGroup: rg.name.toLowerCase(),
      location: rg.location,
      kind: null,
      tags: argTags(tags),
      Details: details(ctx, rg, "microsoft.network/networkinterfaces", n.name, { properties: { provisioningState: "Succeeded", hostedWorkloads: [], ipConfigurations: [{ name: "ipconfig1", properties: { privateIPAllocationMethod: "Dynamic", primary: true } }], enableAcceleratedNetworking: false, nicType: "Standard" } }, tags)
    };
  });
  const pips = PIPS.filter((p) => p.to !== "UNASSIGNED" || present(orphanLife("pip" + p.name, 0.3, 0.12), w));
  const pipRows = pips.map((p) => {
    const rg = rgNamed(ctx, p.rg);
    const g = rngFor("pip", p.name, w);
    const mb = p.traffic === "high" ? round(g.float(2e3, 9e4), 1) : p.traffic === "low" ? round(g.float(2, 140), 1) : 0;
    const syn = p.traffic === "high" ? g.int(4e4, 2e6) : p.traffic === "low" ? g.int(0, 900) : 0;
    const status = p.to === "UNASSIGNED" ? "UNASSIGNED" : mb > 1 || syn > 0 ? "ACTIVE" : "ASSIGNED/NO TRAFFIC";
    return azRow(rg, { IpAddress: p.to === "UNASSIGNED" && p.alloc === "Dynamic" ? "Not Assigned" : publicIp(p.name), ResourceGroup: rg.name.toUpperCase(), Sku: p.sku, Allocation: p.alloc, AssociatedTo: p.to, TrafficMB: mb, SynCount: syn, Status: status });
  });
  out.az["Az-Report-NICnPublicIP.ps1"] = [...nicRows, ...pipRows];
  out.kql["Public-IPs.kql"] = pips.filter((p) => p.to === "UNASSIGNED").map((p) => {
    const rg = rgNamed(ctx, p.rg);
    const tags = tagsOf(rg);
    return {
      name: p.name,
      subscriptionId: rg.sub.id,
      Resource: armId(rg, "Microsoft.Network", "publicIPAddresses", p.name),
      resourceGroup: rg.name.toLowerCase(),
      location: rg.location,
      Type: p.sku,
      AllocationMethod: p.alloc,
      tags: argTags(tags),
      Details: details(ctx, rg, "microsoft.network/publicipaddresses", p.name, { sku: { name: p.sku, tier: "Regional" }, properties: { publicIPAllocationMethod: p.alloc, publicIPAddressVersion: "IPv4", idleTimeoutInMinutes: 4, ipConfiguration: "", natGateway: "", publicIPPrefix: "" } }, tags)
    };
  });
  out.kql["Public-IP-Info.kql"] = pips.filter((p) => p.to.startsWith("NIC: ")).map((p) => {
    const rg = rgNamed(ctx, p.rg);
    const nicName = p.to.replace("NIC: ", "");
    return { subscriptionId: rg.sub.id, resourceGroup: rg.name.toLowerCase(), nic: nicName, location: rg.location, pipId: armId(rg, "Microsoft.Network", "publicIPAddresses", p.name) };
  });
  const VPN = [
    { name: "vpng-hub-prod-weu-01", rg: "rg-hub-network-prod-weu-001", sku: "VpnGw1", connections: 3, connected: 2, active: true },
    { name: "vpng-legacy-site-neu-01", rg: "rg-hub-network-prod-neu-001", sku: "VpnGw1", connections: 0, connected: 0, active: false }
  ];
  out.az["Az-Report-VPNGateway.ps1"] = VPN.map((v) => {
    const rg = rgNamed(ctx, v.rg);
    const g = rngFor("vpn", v.name, w);
    const ing = v.active ? round(g.float(60, 420), 2) : 0, eg = v.active ? round(g.float(120, 900), 2) : 0;
    const status = v.connections === 0 ? "IDLE" : v.connected === 0 && eg === 0 && ing === 0 ? "IDLE" : eg < 0.01 && ing < 0.01 ? "LOW ACTIVITY" : "ACTIVE";
    return azRow(rg, { Name: v.name, ResourceGroup: rg.name, Location: rg.location, Sku: v.sku, VpnType: "RouteBased", Connections: v.connections, ConnectedNow: v.connected, IngressGB30d: ing, EgressGB30d: eg, AvgBandwidthKBps: v.active ? round(g.float(180, 1400)) : 0, Status: status });
  });
  out.kql["Virtual-Network-Gateways.kql"] = VPN.filter((v) => v.connections === 0).map((v) => {
    const rg = rgNamed(ctx, v.rg);
    const tags = tagsOf(rg);
    return {
      name: v.name,
      subscriptionId: rg.sub.id,
      Resource: armId(rg, "Microsoft.Network", "virtualNetworkGateways", v.name),
      resourceGroup: rg.name.toLowerCase(),
      location: rg.location,
      GatewayType: "Vpn",
      SKU: v.sku,
      Tier: v.sku,
      tags: argTags(tags),
      Details: details(ctx, rg, "microsoft.network/virtualnetworkgateways", v.name, { properties: { gatewayType: "Vpn", vpnType: "RouteBased", sku: { name: v.sku, tier: v.sku, capacity: 2 }, activeActive: false, enableBgp: false } }, tags)
    };
  });
  const list = (file, type, provider, armType, items, shape) => {
    out.kql[file] = items.filter((o) => present(orphanLife(file + o.name), w)).map((o) => {
      const rg = rgNamed(ctx, o.rg);
      const tags = tagsOf(rg);
      const id = armId(rg, provider, armType, o.name);
      const d = details(ctx, rg, type, o.name, { sku: o.sku ?? null, properties: o.props ?? {} }, tags);
      return shape(o, rg, tags, id, d);
    });
  };
  const std = (o, rg, tags, id, d, extra = {}) => ({ name: o.name, subscriptionId: rg.sub.id, Resource: id, resourceGroup: rg.name.toLowerCase(), location: rg.location, ...extra, tags: argTags(tags), Details: d });
  list(
    "Application-Gateways.kql",
    "microsoft.network/applicationgateways",
    "Microsoft.Network",
    "applicationGateways",
    [{ name: "agw-poc-iot-neu-01", rg: "rg-poc-iot-neu-001", sku: { name: "WAF_v2", tier: "WAF_v2", capacity: 2 }, props: { backendAddressPools: [{ name: "appGatewayBackendPool", properties: { backendAddresses: [] } }] } }],
    (o, rg, tags, id, d) => ({ name: o.name, subscriptionId: rg.sub.id, Resource: id, resourceGroup: rg.name.toLowerCase(), location: rg.location, SKUTier: "WAF_v2", SKUCapacity: 2, tags: argTags(tags), Details: d })
  );
  list("DDoS-Protections.kql", "microsoft.network/ddosprotectionplans", "Microsoft.Network", "ddosProtectionPlans", [{ name: "ddos-azpilot-prod", rg: "rg-hub-network-prod-weu-001", props: { provisioningState: "Succeeded" } }], (o, rg, t, id, d) => std(o, rg, t, id, d));
  list(
    "Front-Door-WAF-Policy.kql",
    "microsoft.network/frontdoorwebapplicationfirewallpolicies",
    "Microsoft.Network",
    "frontdoorWebApplicationFirewallPolicies",
    [{ name: "wafpolicylegacyfd", rg: "rg-webshop-prod-weu-001", sku: { name: "Premium_AzureFrontDoor" }, props: { securityPolicyLinks: [] } }],
    (o, rg, tags, id, d) => ({ name: o.name, Resource: id, resourceGroup: rg.name.toLowerCase(), location: rg.location, subscriptionId: rg.sub.id, Sku: "Premium_AzureFrontDoor", tags: argTags(tags), Details: d })
  );
  list("IP-Groups.kql", "microsoft.network/ipgroups", "Microsoft.Network", "ipGroups", [{ name: "ipg-onprem-old-ranges", rg: "rg-hub-network-prod-weu-001", props: { ipAddresses: ["192.168.40.0/24", "192.168.41.0/24"], firewalls: [], firewallPolicies: [] } }], (o, rg, t, id, d) => std(o, rg, t, id, d));
  list(
    "Load-Balancers.kql",
    "microsoft.network/loadbalancers",
    "Microsoft.Network",
    "loadBalancers",
    [{ name: "lb-legacy-test", rg: "rg-erp-test-weu-001", sku: { name: "Standard", tier: "Regional" }, props: { backendAddressPools: [], inboundNatRules: [] } }],
    (o, rg, tags, id, d) => std(o, rg, tags, id, d, { Type: "Standard" })
  );
  list(
    "NAT-Gateways.kql",
    "microsoft.network/natgateways",
    "Microsoft.Network",
    "natGateways",
    [{ name: "natgw-poc-iot-neu-01", rg: "rg-poc-iot-neu-001", sku: { name: "Standard", tier: "Regional" } }],
    (o, rg, tags, id, d) => std(o, rg, tags, id, d, { Sku: "Standard", Tier: "Regional" })
  );
  list("Private-DNS-zones.kql", "microsoft.network/privatednszones", "Microsoft.Network", "privateDnsZones", [
    { name: "privatelink.blob.core.windows.net", rg: "rg-data-platform-dev-weu-001", props: { numberOfRecordSets: 2, numberOfVirtualNetworkLinks: 0 } },
    { name: "privatelink.database.windows.net", rg: "rg-erp-test-weu-001", props: { numberOfRecordSets: 3, numberOfVirtualNetworkLinks: 0 } },
    { name: "azpilot-old.internal", rg: "rg-temp-migration-test", props: { numberOfRecordSets: 11, numberOfVirtualNetworkLinks: 0 } }
  ], (o, rg, tags, id, d) => std(o, rg, tags, id, d, { NumberOfRecordSets: o.props.numberOfRecordSets }));
  list("Route-Tables.kql", "microsoft.network/routetables", "Microsoft.Network", "routeTables", [{ name: "rt-spoke-legacy", rg: "rg-hub-network-prod-weu-001", props: { routes: [{ name: "to-fw", properties: { addressPrefix: "0.0.0.0/0", nextHopType: "VirtualAppliance" } }] } }, { name: "rt-poc-iot", rg: "rg-poc-iot-neu-001", props: { routes: [] } }], (o, rg, t, id, d) => std(o, rg, t, id, d));
  list("Traffic-Manager-Profiles.kql", "microsoft.network/trafficmanagerprofiles", "Microsoft.Network", "trafficManagerProfiles", [{ name: "tm-webshop-failover", rg: "rg-webshop-prod-weu-001", props: { endpoints: [], profileStatus: "Enabled", trafficRoutingMethod: "Priority" } }], (o, rg, t, id, d) => std(o, rg, t, id, d));
  list("Virtual-Networks.kql", "microsoft.network/virtualnetworks", "Microsoft.Network", "virtualNetworks", [{ name: "vnet-test-1", rg: "rg-test-1", props: { addressSpace: { addressPrefixes: ["10.99.0.0/16"] }, subnets: [] } }], (o, rg, t, id, d) => std(o, rg, t, id, d));
  const peDefs = [
    { name: "pe-sqlerp-test-weu", rg: "rg-erp-test-weu-001", svc: "sql-erp-test-weu-01", type: "microsoft.sql/servers", group: "sqlServer", vnet: "vnet-spoke-erp-nonprod-weu", subnet: "snet-private-endpoints" },
    { name: "pe-stdpdev-blob-weu", rg: "rg-data-platform-dev-weu-001", svc: "stdpdevoldweu001", type: "microsoft.storage/storageaccounts", group: "blob", vnet: "vnet-spoke-dp-nonprod-weu", subnet: "snet-private-endpoints" },
    { name: "pe-kv-migration-weu", rg: "rg-temp-migration-test", svc: "kv-migration-old", type: "microsoft.keyvault/vaults", group: "vault", vnet: "vnet-spoke-erp-nonprod-weu", subnet: "snet-private-endpoints" }
  ];
  list("Private-Endpoints.kql", "microsoft.network/privateendpoints", "Microsoft.Network", "privateEndpoints", peDefs.map((p) => ({ name: p.name, rg: p.rg, extra: p })), (o, rg, tags, id, d) => {
    const p = o.extra;
    const vnetId = `/subscriptions/${rg.sub.id}/resourceGroups/${rg.name}/providers/Microsoft.Network/virtualNetworks/${p.vnet}`;
    return { name: o.name, subscriptionId: rg.sub.id, Resource: id, resourceGroup: rg.name.toLowerCase(), location: rg.location, serviceName: p.svc, serviceTypeEnum: p.type, groupIds: p.group, vnetId, vnetName: p.vnet, subnetId: `${vnetId}/subnets/${p.subnet}`, subnetName: p.subnet, tags: argTags(tags), Details: d };
  });
  const subnetDefs = [
    { vnet: "vnet-spoke-erp-nonprod-weu", rg: "rg-erp-test-weu-001", subnet: "snet-reserved-01" },
    { vnet: "vnet-spoke-erp-prod-weu", rg: "rg-erp-prod-weu-001", subnet: "snet-erp-legacy" },
    { vnet: "vnet-spoke-crm-prod-weu", rg: "rg-crm-prod-weu-001", subnet: "snet-crm-spare" },
    { vnet: "vnet-spoke-dp-nonprod-weu", rg: "rg-data-platform-dev-weu-001", subnet: "snet-dp-scratch" },
    { vnet: "vnet-poc-iot-neu", rg: "rg-poc-iot-neu-001", subnet: "default" }
  ];
  out.kql["Subnets.kql"] = subnetDefs.filter((s) => present(orphanLife("subnet" + s.subnet, 0.28, 0.12), w)).map((s) => {
    const rg = rgNamed(ctx, s.rg);
    const vnetId = armId(rg, "Microsoft.Network", "virtualNetworks", s.vnet);
    return {
      name: s.vnet,
      subscriptionId: rg.sub.id,
      SubnetName: s.subnet,
      vNetId: vnetId,
      SubnetId: `${vnetId}/subnets/${s.subnet}`,
      resourceGroup: rg.name.toLowerCase(),
      location: rg.location,
      vNetName: s.vnet,
      Details: details(ctx, rg, "microsoft.network/virtualnetworks", s.vnet, { properties: { addressSpace: { addressPrefixes: ["10.20.0.0/16"] }, subnets: [{ name: s.subnet, properties: { addressPrefix: "10.20.9.0/27", delegations: [], privateEndpointNetworkPolicies: "Disabled" } }] } }, tagsOf(rg))
    };
  });
  void stable;
  return out;
};
var network_default = network;

// scripts/demo/azure/platform.ts
var iso2 = (d) => d.toISOString().replace(/\.\d{3}Z$/, "Z");
var lifeFor3 = (ctx, key, resolved, added = 0) => findingLife(rngFor("life", key), ctx.weeks, resolved, added);
var platform = (ctx, w) => {
  const out = empty();
  const runDate = ctx.world.runDates[w];
  const prodSub = ctx.world.subs[0];
  const WS = [
    ["log-azpilot-prod-weu-01", "rg-monitoring-prod-weu-001", "high", 412],
    ["log-azpilot-nonprod-weu-01", "rg-monitoring-prod-weu-001", "low", 38],
    ["log-avd-prod-weu-01", "rg-avd-prod-weu-001", "high", 61],
    [`DefaultWorkspace-${prodSub.id}-WEU`, "DefaultResourceGroup-WEU", "low", 0.6],
    ["log-poc-iot-neu-01", "rg-poc-iot-neu-001", "idle", 0]
  ];
  out.az["Az-Report-LogAnalytics.ps1"] = WS.map(([name, rgName, act, gb]) => {
    const rg = rgNamed(ctx, rgName);
    const g = rngFor("law", name, w);
    const ing = act === "idle" ? 0 : round(wobble(gb, 0.08, name, w), 2);
    const hosts = act === "high" ? g.int(28, 64) : act === "low" ? g.int(0, 6) : 0;
    return azRow(rg, {
      Name: name,
      ResourceGroup: rg.name,
      Sku: "PerGB2018",
      IngestedGB: ing,
      ActiveTables: act === "high" ? g.int(22, 41) : act === "low" ? g.int(2, 9) : 0,
      ConnectedHosts: hosts,
      LastDataAt: act === "idle" ? null : iso2(addDays(runDate, -g.int(0, 1))),
      Status: ing > 1 ? "ACTIVE" : ing > 0 || hosts > 0 ? "LOW ACTIVITY" : "INACTIVE"
    });
  });
  const AA = [
    ["aa-azpilot-ops-weu-01", "rg-monitoring-prod-weu-001", 4, [["Stop-NonProd-VMs", "PowerShell", "Published", 6, 0], ["Start-NonProd-VMs", "PowerShell", "Published", 6, 0], ["Rotate-StorageKeys", "PowerShell", "Published", 1, 0], ["Cleanup-OldSnapshots", "PowerShell72", "Published", 4, 0], ["Report-Orphaned-Resources", "PowerShell72", "Published", 4, 1], ["Sync-DNS-Records", "PowerShell", "Published", 24, 2]], 3],
    ["aa-azpilot-patching-weu-01", "rg-backup-prod-weu-001", 2, [["Patch-Windows-Servers", "PowerShell", "Published", 4, 0], ["Patch-Linux-Servers", "PowerShell", "Published", 4, 0]], 1],
    ["aa-legacy-patching", "rg-temp-migration-test", 0, [["Legacy-Patch-Cycle", "Graph", "Edit", 0, 0], ["Test-Runbook-1", "PowerShell", "New", 0, 0], ["Old-DSC-Compile", "PowerShell", "Published", 0, 0]], 0]
  ];
  const acctRows = [], rbRows = [];
  for (const [name, rgName, scheds, runbooks] of AA.map(([n, r, s, rb]) => [n, r, s, rb])) {
    const rg = rgNamed(ctx, rgName);
    const g = rngFor("aa", name, w);
    const spec = AA.find((a) => a[0] === name);
    let total = 0;
    for (const [rbName, type, state, runsPerMonth, failedBase] of runbooks) {
      const jobs = state === "Published" ? Math.round(wobble(runsPerMonth * 1, 0, rbName)) + (runsPerMonth > 0 ? g.int(0, 1) : 0) : 0;
      const failed = Math.min(jobs, failedBase + (jobs > 10 && g.chance(0.4) ? 1 : 0));
      total += jobs;
      const rbStatus = jobs > 10 ? "ACTIVE" : jobs > 0 ? "LOW ACTIVITY" : "INACTIVE";
      rbRows.push(azRow(rg, {
        Account: name,
        Runbook: rbName,
        Type: type,
        State: state,
        Jobs: jobs,
        Completed: jobs - failed,
        Failed: failed,
        LinkedSchedules: jobs > 0 ? 1 : 0,
        LastRun: jobs > 0 ? iso2(addDays(runDate, -g.int(0, 6))) : null,
        LastModified: iso2(addDays(ctx.world.latest, -rngFor("rbm", rbName).int(20, 700))),
        Status: rbStatus
      }));
    }
    acctRows.push(azRow(rg, { Account: name, ResourceGroup: rg.name, TotalJobs: total, Runbooks: runbooks.length, ActiveSchedules: spec[2], Status: total > 10 ? "ACTIVE" : total > 0 ? "LOW ACTIVITY" : "INACTIVE" }));
  }
  out.az["Az-Report-AutomationAccount.ps1"] = [...acctRows, ...rbRows];
  const RSV = [["rsv-azpilot-prod-weu-01", "rg-backup-prod-weu-001", 214, 3], ["rsv-azpilot-nonprod-weu-01", "rg-backup-prod-weu-001", 31, 1], ["rsv-legacy-neu-01", "rg-temp-migration-test", 0, 0]];
  const vaultRows = [], itemRows = [];
  const protectedVms = ["vm-erp-app-01", "vm-erp-app-02", "vm-erp-sql-01", "vm-crm-web-01", "vm-crm-web-02", "vm-crm-db-01", "vm-dp-etl-01", "vm-hub-dc-01", "vm-hub-dc-02", "vm-int-bridge-01"];
  for (const [name, rgName, jobsBase, failedBase] of RSV) {
    const rg = rgNamed(ctx, rgName);
    const g = rngFor("rsv", name, w);
    const jobs = jobsBase === 0 ? 0 : Math.round(wobble(jobsBase, 0.07, name, w));
    const failed = jobs === 0 ? 0 : Math.min(jobs, failedBase + g.int(0, 2));
    vaultRows.push(azRow(rg, { Vault: name, ResourceGroup: rg.name, TotalJobs: jobs, Completed: jobs - failed, Failed: failed, InProgress: jobs ? g.int(0, 1) : 0, LastJobTime: jobs ? iso2(addDays(runDate, -g.int(0, 1))) : null, Status: jobs > 10 ? "ACTIVE" : jobs > 0 ? "LOW ACTIVITY" : "INACTIVE" }));
    const items = name === "rsv-azpilot-prod-weu-01" ? [...protectedVms.map((v) => [v, "VM"]), ["stavdprofilesprodweu001;fslogix", "AzureFileShare"], ["sqldb-erp-main", "MSSQL"]] : name === "rsv-azpilot-nonprod-weu-01" ? [["vm-erp-app-t01", "VM"], ["vm-devops-agent-01", "VM"]] : [];
    items.forEach(([item, type], i) => {
      const ig = rngFor("rsvitem", name, item, w);
      const stopped = item === "vm-int-bridge-01" && w >= 3;
      const bad = !stopped && ig.chance(0.06);
      itemRows.push(azRow(rg, {
        Vault: name,
        ItemName: item,
        WorkloadType: type,
        ProtectionStatus: stopped ? "ProtectionStopped" : "Healthy",
        ProtectionState: stopped ? "ProtectionStopped" : "Protected",
        LastBackup: iso2(addDays(runDate, -(stopped ? 22 + (w - 3) * 7 : ig.int(0, 1)))),
        HealthStatus: bad ? "ActionRequired" : stopped ? "Unknown" : "Passed"
      }));
      void i;
    });
  }
  out.az["Az-Report-BackupVaultsNItems.ps1"] = [...vaultRows, ...itemRows];
  const EG = [["evgt-orders-prod-weu", "rg-integration-prod-weu-001", "high"], ["evgt-blob-events-prod-weu", "rg-data-platform-prod-weu-001", "high"], ["evgt-crm-changes-prod-weu", "rg-crm-prod-weu-001", "low"], ["evgt-iot-poc-neu", "rg-poc-iot-neu-001", "idle"], ["evgt-legacy-webhooks", "rg-integration-test-weu-001", "idle"], ["evgt-devops-notify", "rg-devops-shared-weu-001", "low"]];
  out.az["Az-Report-EventGrid.ps1"] = EG.map(([name, rgName, act]) => {
    const rg = rgNamed(ctx, rgName);
    const g = rngFor("eg", name, w);
    const pub = act === "high" ? Math.round(wobble(g.int(6e4, 9e5), 0.1, name, w)) : act === "low" ? g.int(4, 80) : 0;
    const failed = act === "high" ? g.int(0, Math.max(1, Math.round(pub * 5e-4))) : 0;
    return azRow(rg, { Name: name, ResourceGroup: rg.name, Published: pub, Matched: pub, Delivered: pub - failed, DeliveryFailed: failed, AvgLatencyMs: pub ? round(g.float(18, 140)) : null, Status: pub > 100 ? "ACTIVE" : pub > 0 ? "LOW ACTIVITY" : "INACTIVE" });
  });
  const SB = [["sb-azpilot-prod-weu", "rg-integration-prod-weu-001", "high"], ["sb-azpilot-test-weu", "rg-integration-test-weu-001", "low"], ["sb-legacy-biztalk-weu", "rg-integration-prod-weu-001", "idle"]];
  out.az["Az-Report-ServiceBus.ps1"] = SB.map(([name, rgName, act]) => {
    const rg = rgNamed(ctx, rgName);
    const g = rngFor("sb", name, w);
    const inMsg = act === "high" ? Math.round(wobble(g.int(3e5, 4e6), 0.1, name, w)) : act === "low" ? g.int(2, 90) : 0;
    const outMsg = Math.round(inMsg * g.float(0.97, 1, 3));
    return azRow(rg, { Name: name, ResourceGroup: rg.name, IncomingMsgs: inMsg, OutgoingMsgs: outMsg, AvgConnections: act === "idle" ? 0 : round(g.float(2, 40)), SuccessfulReqs: inMsg + outMsg, ThrottledReqs: act === "high" ? g.int(0, 30) : 0, Status: inMsg > 100 || outMsg > 100 ? "ACTIVE" : inMsg > 0 || outMsg > 0 ? "LOW ACTIVITY" : "INACTIVE" });
  });
  const SR = [["sigr-webshop-chat-prod-weu", "rg-webshop-prod-weu-001", "high"], ["sigr-poc-iot-neu", "rg-poc-iot-neu-001", "idle"]];
  out.az["Az-Report-SignalRActivity.ps1"] = SR.map(([name, rgName, act]) => {
    const rg = rgNamed(ctx, rgName);
    const g = rngFor("sr", name, w);
    const msgs = act === "high" ? Math.round(wobble(g.int(4e5, 2e6), 0.1, name, w)) : 0;
    const peak = act === "high" ? g.int(80, 420) : 0;
    return azRow(rg, { Name: name, ResourceGroup: rg.name, PeakConnections: peak, ConnectionOpens: Math.round(peak * g.float(8, 30)), Messages: msgs, InboundMB: round(msgs / 4e3, 1), OutboundMB: round(msgs / 900, 1), Status: msgs > 100 || peak > 0 ? "ACTIVE" : "INACTIVE" });
  });
  const untagged = ctx.world.rgs.filter((r) => Object.keys(r.tags).length === 0).filter((r) => present(lifeFor3(ctx, "untag" + r.name, 0.25), w));
  out.kql["RGs-no-TAGs-no-Ownership.kql"] = untagged.map((r) => ({ subscriptionId: r.sub.id, resourceGroup: r.name, location: r.location, tags: {} })).sort((a, b) => a.subscriptionId.localeCompare(b.subscriptionId) || a.resourceGroup.localeCompare(b.resourceGroup));
  const expiredSandboxes = ctx.world.rgs.filter((r) => r.name.startsWith("rg-sandbox-") && r.tags.Expiration && new Date(r.tags.Expiration).getTime() < ctx.world.latest.getTime()).slice(0, 2);
  const emptyRgs = [ctx.world.rgs.find((r) => r.name === "DefaultResourceGroup-WEU"), ...expiredSandboxes].filter((r) => present(lifeFor3(ctx, "emptyrg" + r.name, 0.3, 0), w));
  out.kql["Resource-Groups.kql"] = emptyRgs.map((r) => {
    const tags = tagsOf(r);
    return {
      name: r.name,
      subscriptionId: r.sub.id,
      Resource: `/subscriptions/${r.sub.id}/resourceGroups/${r.name}`,
      resourceGroup: r.name.toLowerCase(),
      location: r.location,
      tags: argTags(tags),
      Details: { id: `/subscriptions/${r.sub.id}/resourceGroups/${r.name}`, name: r.name, type: "microsoft.resources/subscriptions/resourcegroups", tenantId: ctx.world.tenantId, kind: "", location: r.location, resourceGroup: r.name.toLowerCase(), subscriptionId: r.sub.id, managedBy: "", sku: null, plan: null, properties: { provisioningState: "Succeeded" }, tags: argTags(tags), identity: null, zones: null, extendedLocation: null }
    };
  });
  void armId;
  void details;
  return out;
};
var platform_default = platform;

// scripts/demo/azure/index.ts
var DOMAINS = [compute_default, web_default, data_default, network_default, platform_default];
function azureRun(ctx, w) {
  const merged = { az: {}, kql: {} };
  for (const d of DOMAINS) {
    const o = d(ctx, w);
    Object.assign(merged.az, o.az);
    Object.assign(merged.kql, o.kql);
  }
  return merged;
}

// scripts/demo/directory.ts
var ROLE_IDS = {
  "Global Administrator": "62e90394-69f5-4237-9190-012177145e10",
  "Privileged Role Administrator": "e8611ab8-c189-46e8-94e1-60213ab1f814",
  "User Administrator": "fe930be7-5e62-47db-91af-98c3a49a38b1",
  "Exchange Administrator": "29232cdf-9323-42fd-ade2-1d097af3e4de",
  "SharePoint Administrator": "f28a1f50-f6e7-4571-818b-6a12f2af6b6c",
  "Security Administrator": "194ae4cb-b126-40b2-bd5b-6091b380977d",
  "Conditional Access Administrator": "b1be1c3e-b65d-4f19-8427-f6fa0d97feb9",
  "Application Administrator": "9b895d92-2cd3-44c7-9d02-a6ac2d5ea5c3",
  "Helpdesk Administrator": "729827e3-9c14-49f7-bb1b-9608f156bbb8",
  "Billing Administrator": "b0f54661-2d74-4c50-afa3-1ec803f12efe",
  "Global Reader": "f2ef992c-3afb-46b9-b7cf-a126ee74c451",
  "Teams Administrator": "69091246-20e8-4a56-aa4d-066075b2a7a8",
  "Intune Administrator": "3a2c62db-5318-420d-8d74-23affee5d9d5",
  "Groups Administrator": "fdd7a751-b60b-444a-984c-02652fe8fa1c"
};
var PERMS_APP = ["User.Read.All", "Group.Read.All", "Directory.Read.All", "Mail.Send", "Sites.Read.All", "Application.Read.All", "AuditLog.Read.All", "Reports.Read.All", "Policy.Read.All", "Files.Read.All"];
var PERMS_DELEGATED = ["User.Read", "offline_access", "openid", "profile", "email", "Mail.Read", "Calendars.Read", "Files.ReadWrite", "Sites.ReadWrite.All"];
function buildDirectory(world, seed = world.seed) {
  const r = new Rng(`${seed}|directory`);
  const L = world.latest;
  const T = world.tenantName.toLowerCase();
  const admins = world.admins;
  const members = world.members.filter((p) => p.enabled);
  const appDefs = [
    // name, audience, #secrets, #certs, #app perms, last sign-in (days ago)
    ["azpilot-erp-api", "AzureADMyOrg", 1, 1, 2, 0],
    ["azpilot-erp-portal", "AzureADMyOrg", 1, 0, 0, 0],
    ["azpilot-webshop-frontend", "AzureADMyOrg", 2, 0, 0, 0],
    ["azpilot-webshop-checkout-api", "AzureADMyOrg", 1, 1, 1, 0],
    ["azpilot-crm-connector", "AzureADMyOrg", 1, 0, 3, 1],
    ["azpilot-data-ingest", "AzureADMyOrg", 1, 1, 2, 0],
    ["azpilot-hr-portal-sso", "AzureADMyOrg", 1, 0, 0, 3],
    ["azpilot-devops-pipeline", "AzureADMyOrg", 2, 0, 1, 0],
    ["azpilot-terraform-sp", "AzureADMyOrg", 1, 1, 2, 2],
    ["azpilot-backup-agent", "AzureADMyOrg", 1, 0, 1, 1],
    ["azpilot-monitoring-exporter", "AzureADMyOrg", 1, 0, 2, 0],
    ["azpilot-intranet", "AzureADMyOrg", 1, 0, 0, 5],
    ["azpilot-powerbi-gateway", "AzureADMyOrg", 1, 0, 1, 0],
    ["azpilot-iot-poc", "AzureADMyOrg", 1, 0, 0, 187],
    ["azpilot-mobile-app", "AzureADMultipleOrgs", 0, 0, 0, 2],
    ["azpilot-partner-portal", "AzureADMultipleOrgs", 1, 0, 0, 1],
    ["azpilot-graph-automation", "AzureADMyOrg", 1, 1, 6, 0],
    ["azpilot-sftp-bridge", "AzureADMyOrg", 1, 0, 0, 9],
    ["old-poc-app-2023", "AzureADMyOrg", 1, 0, 0, null],
    ["test-app-registration", "AzureADMyOrg", 1, 0, 0, null],
    ["azpilot-hackathon-demo", "AzureADMyOrg", 1, 0, 0, 96],
    ["azpilot-legacy-reporting", "AzureADMyOrg", 1, 0, 1, 410]
  ];
  const apps = appDefs.map(([displayName, audience, nSecrets, nCerts, nAppPerms, signIn]) => {
    const created = addDays(L, -r.int(90, 1300));
    const mkSecret = (kind) => {
      const end = addDays(L, r.weighted([[-r.int(8, 140), 2], [r.int(6, 55), 2], [r.int(70, 700), 5]]));
      return { name: kind === "cert" ? `${displayName}-cert` : r.pick(["client-secret", "Pipeline secret", "prod-secret-2025", "automation", "Secret 1"]), start: addDays(end, -r.pick([180, 365, 730])), end };
    };
    const owners = r.sample(admins, r.int(0, 2)).map((p) => p.upn);
    return {
      id: r.guid(),
      appId: r.guid(),
      spId: r.guid(),
      displayName,
      createdOn: created,
      audience,
      owners,
      secrets: Array.from({ length: nSecrets }, () => mkSecret("secret")),
      certs: Array.from({ length: nCerts }, () => mkSecret("cert")),
      appPerms: r.sample(PERMS_APP, nAppPerms),
      delegatedPerms: r.chance(0.7) ? r.sample(PERMS_DELEGATED, r.int(1, 4)) : [],
      idUri: r.chance(0.55) ? `api://${r.guid()}` : null,
      lastSignInDaysAgo: signIn
    };
  });
  const saas = [
    ["Salesforce", "saml", true, 0, "Active", 38],
    ["ServiceNow", "saml", true, 0, "Active", 22],
    ["Slack", "oidc", false, 0, "Active", 96],
    ["Zoom", "saml", false, 1, "NotConfigured", 104],
    ["DocuSign", "saml", true, 3, "NotConfigured", 27],
    ["Atlassian Cloud", "saml", true, 0, "Active", 71],
    ["Adobe Acrobat Sign", "oidc", false, 112, "NotConfigured", 9],
    ["Miro", "saml", false, 2, "NotConfigured", 33],
    ["Notion", "oidc", false, 8, "NotConfigured", 41],
    ["Figma", "saml", false, 4, "NotConfigured", 17],
    ["Asana", "oidc", false, 267, "NotConfigured", 6],
    ["HubSpot", "oidc", false, 1, "NotConfigured", 24],
    ["Workday", "saml", true, 0, "Active", 118],
    ["GitHub Enterprise Cloud - azpilot", "saml", true, 0, "Active", 34],
    ["Datadog", "saml", false, 5, "NotConfigured", 12],
    ["PagerDuty", "saml", true, 6, "Active", 11],
    ["Dropbox Business", "oidc", false, 143, "NotConfigured", 5],
    ["Lucidchart", "saml", false, 198, "NotConfigured", 4],
    ["Smartsheet", "saml", false, 12, "NotConfigured", 15],
    ["SurveyMonkey", "password", false, 321, "NotConfigured", 3],
    ["Canva", "oidc", false, 14, "NotConfigured", 19],
    ["Trello", "oidc", false, 205, "NotConfigured", 4],
    ["Box", "saml", false, 389, "NotConfigured", 2],
    ["Cisco Webex", "saml", false, 118, "NotConfigured", 7],
    ["1Password Business", "saml", true, 0, "Active", 109],
    ["Concur", "saml", true, 7, "Active", 52],
    ["Personio", "saml", true, 1, "Active", 14],
    ["Greenhouse", "saml", false, 36, "NotConfigured", 6],
    ["Lattice", "oidc", false, 22, "NotConfigured", 18],
    ["Postman", "oidc", false, 91, "NotConfigured", 8]
  ];
  const entApps = saas.map(([name, sso, scimOn, signIn, scim, memberCount]) => ({
    id: r.guid(),
    appId: r.guid(),
    name,
    ssoUrl: sso === "password" ? null : `https://${name.toLowerCase().replace(/[^a-z0-9]+/g, "")}.example/sso/${T}`,
    lastSignInDaysAgo: signIn,
    scim: scimOn ? scim : scim === "Active" ? "Active" : "Disabled",
    assignmentRequired: r.chance(0.6),
    members: memberCount,
    owners: r.sample(admins, r.int(0, 2)).map((p) => p.upn),
    createdOn: addDays(L, -r.int(120, 1400)),
    sso
  }));
  const sharedDefs = [
    // name, licence, sign-in enabled, last activity days ago, has delegates
    ["Info", null, false, 0, true],
    ["Support", null, false, 0, true],
    ["Sales", "SPE_E3", true, 0, true],
    ["HR Team", null, false, 4, true],
    ["Finance", "EXCHANGESTANDARD", false, 1, true],
    ["Invoices", null, false, 0, true],
    ["Careers", null, false, 61, true],
    ["Marketing", "EXCHANGESTANDARD", true, 18, true],
    ["Facilities", null, false, 214, false],
    ["Old Webshop Orders", null, true, 402, false],
    ["Press", null, false, null, false]
  ];
  const shared = sharedDefs.map(([n, lic, signIn, act, deleg]) => {
    const smtp = `${n.toLowerCase().replace(/ /g, ".")}@${world.domain}`;
    const delegatePool = world.members.filter((p) => p.enabled && p.department !== "Warehouse");
    return {
      name: n,
      smtp,
      createdOn: addDays(L, -r.int(200, 1600)),
      items: act === null ? 0 : r.int(120, 48e3),
      sizeBytes: act === null ? 0 : r.int(8e7, 18e9),
      delegates: deleg ? r.sample(delegatePool, r.int(1, 5)).map((p) => p.displayName) : [],
      sendAs: deleg && r.chance(0.6) ? r.sample(delegatePool, r.int(1, 2)).map((p) => p.upn) : [],
      licensed: lic,
      signInEnabled: signIn,
      lastLogonDaysAgo: act,
      lastMailInDaysAgo: act === null ? null : act + r.int(0, 3),
      lastMailOutDaysAgo: act === null || act > 100 ? null : act + r.int(0, 9),
      forwarding: n === "Old Webshop Orders" ? `archive@${world.domain}` : null,
      rules: r.int(0, 6)
    };
  });
  const dlDefs = [["All Staff", 131, 1], ["Engineering", 28, 1], ["Warehouse Shift A", 11, 1], ["Warehouse Shift B", 9, 0], ["Store Managers", 6, 1], ["Project Phoenix", 0, 0], ["Old Intranet Editors", 0, 0], ["Legal Review", 3, 0], ["Event Committee 2024", 0, 1], ["IT Alerts", 7, 2], ["Board Papers", 0, 0], ["Finance Approvers", 5, 1]];
  const dls = dlDefs.map(([n, m, o]) => ({
    name: n,
    smtp: `${n.toLowerCase().replace(/ /g, "-")}@${world.domain}`,
    members: m,
    owners: o ? r.sample(world.members.filter((p) => p.enabled), o).map((p) => p.displayName) : [],
    hidden: r.chance(0.12),
    created: addDays(L, -r.int(300, 1700)),
    changed: addDays(L, -r.int(10, 900))
  }));
  const groupDefs = ["Engineering", "Sales EMEA", "Marketing Campaigns", "Customer Support", "IT Operations", "Finance", "HR Announcements", "Warehouse Planning", "Project Phoenix", "Hackathon Q3", "Webshop Squad", "ERP Rollout", "Data Platform Guild", "Store Operations", "Legal & Compliance", "Old Marketing Events", "Intranet Editors", "Partner Collaboration"];
  const groups2 = groupDefs.map((n, i) => {
    const noOwner = ["Hackathon Q3", "Old Marketing Events", "Project Phoenix", "Intranet Editors", "Partner Collaboration"].includes(n);
    const owners = noOwner ? [] : r.sample(members, r.int(1, 2));
    return { id: r.guid(), name: n, mail: `${n.toLowerCase().replace(/[^a-z0-9]+/g, "")}@${world.domain}`, types: i % 4 === 3 ? "" : "Unified", created: addDays(L, -r.int(60, 1300)), owners, members: r.int(3, 60) };
  });
  const privileged = [];
  const admin = (p, role, type = "Active (Permanent)", expires = null) => privileged.push({ person: p, role, roleId: ROLE_IDS[role], type, expires });
  admins.forEach((p, i) => {
    admin(p, i < 2 ? "Global Administrator" : "User Administrator");
    if (i % 2 === 0) admin(p, "Exchange Administrator", "PIM Eligible", addDays(L, r.int(40, 320)));
  });
  const ordinary = r.sample(members.filter((p) => !admins.includes(p) && p.department !== "IT Operations"), 6);
  admin(ordinary[0], "Global Administrator");
  admin(ordinary[1], "Helpdesk Administrator");
  admin(ordinary[2], "Billing Administrator");
  admin(ordinary[3], "Security Administrator", "PIM Eligible", addDays(L, r.int(20, 200)));
  admin(ordinary[4], "SharePoint Administrator");
  admin(ordinary[5], "Teams Administrator", "PIM Eligible", addDays(L, r.int(60, 365)));
  return { apps, entApps, shared, dls, groups: groups2, privileged, roleIds: ROLE_IDS };
}

// scripts/demo/m365.ts
var SKU = {
  SPE_E3: { name: "Microsoft 365 E3", price: 34.9 },
  SPE_E5: { name: "Microsoft 365 E5", price: 55.22 },
  SPE_F1: { name: "Microsoft 365 F3", price: 10 },
  Microsoft_365_Copilot: { name: "Microsoft 365 Copilot", price: 26 },
  POWER_BI_PRO: { name: "Power BI Pro", price: 12.1 },
  AAD_PREMIUM_P2: { name: "Microsoft Entra ID P2", price: 7.8 },
  EMSPREMIUM: { name: "Enterprise Mobility + Security E5", price: 14.2 },
  OFFICESUBSCRIPTION: { name: "Microsoft 365 Apps for Enterprise", price: 13.2 },
  AAD_PREMIUM: { name: "Microsoft Entra ID P1", price: 5.2 },
  EXCHANGESTANDARD: { name: "Exchange Online Plan 1", price: 4 }
};
var nameOf = (sku) => SKU[sku]?.name ?? sku;
var priceOf = (sku) => SKU[sku]?.price ?? 0;
var iso3 = (d) => d.toISOString().replace(/\.\d{3}Z$/, "Z");
var ymd = (d) => d.toISOString().slice(0, 10);
var bytesText = (b) => `${(b / 1024 ** 3).toFixed(3)} GB (${b.toLocaleString("en-US")} bytes)`;
var refresh = (runDate) => ymd(addDays(runDate, -2));
var agoAt = (agoAtLatest, latest, runDate) => agoAtLatest <= 14 ? agoAtLatest : Math.max(0, agoAtLatest - daysBetween(latest, runDate));
function m365Run(world, dir, w) {
  const runDate = world.runDates[w];
  const latest = world.latest;
  const exist = world.people.filter((p) => existsAt(p, runDate));
  const members = exist.filter((p) => p.kind === "member");
  const guests = exist.filter((p) => p.kind === "guest");
  const active = members.filter((p) => enabledAt(p, runDate));
  const last = (p) => lastSignIn(p, runDate);
  const days = (p) => {
    const d = last(p);
    return d ? daysBetween(runDate, d) : null;
  };
  const out = {};
  const rooms = ["Room Amsterdam-1", "Room Warsaw-2", "Room Berlin-1"];
  out["MailboxReport.ps1"] = [
    ...active.map((p) => {
      const g = rngFor("mbx", p.id);
      const l = last(p);
      return { DisplayName: p.displayName, PrimarySmtpAddress: p.mail, RecipientType: "UserMailbox", ItemCount: g.int(1200, 62e3), TotalSize: bytesText(g.int(12e7, 28e9)), LastLogonTime: l ? iso3(addDays(l, 0)) : null, WhenCreated: iso3(p.createdOn) };
    }),
    ...dir.shared.map((s) => ({ DisplayName: s.name, PrimarySmtpAddress: s.smtp, RecipientType: "SharedMailbox", ItemCount: s.items, TotalSize: bytesText(s.sizeBytes), LastLogonTime: s.lastLogonDaysAgo === null ? null : iso3(addDays(runDate, -agoAt(s.lastLogonDaysAgo, latest, runDate))), WhenCreated: iso3(s.createdOn) })),
    ...rooms.map((n, i) => ({ DisplayName: n, PrimarySmtpAddress: `${n.toLowerCase().replace(/ /g, ".")}@${world.domain}`, RecipientType: "RoomMailbox", ItemCount: 400 + i * 90, TotalSize: bytesText(52e6 + i * 9e6), LastLogonTime: null, WhenCreated: iso3(addDays(latest, -900 - i * 40)) }))
  ];
  out["SharedMailboxes.ps1"] = dir.shared.map((s) => ({
    DisplayName: s.name,
    PrimarySmtpAddress: s.smtp,
    WhenCreated: iso3(s.createdOn),
    ItemCount: s.items,
    TotalSize: bytesText(s.sizeBytes),
    DelegateCount: s.delegates.length,
    Delegates: s.delegates.join("; "),
    LastLogonTime: s.lastLogonDaysAgo === null ? null : iso3(addDays(runDate, -agoAt(s.lastLogonDaysAgo, latest, runDate)))
  }));
  const waste = (p) => p.licenses.map(nameOf).join("; ");
  out["Disabled-Licensed-Users.ps1"] = members.filter((p) => !enabledAt(p, runDate) && p.licenses.length > 0 && daysBetween(runDate, p.createdOn) > 30).map((p) => {
    const l = last(p);
    const d = l ? daysBetween(runDate, l) : null;
    return { DisplayName: p.displayName, UserPrincipalName: p.upn, Department: p.department, LastSignIn: l ? iso3(l) : null, DaysSinceLastSignIn: d ?? "Never", LicenseCount: p.licenses.length, Licenses: waste(p), Status: "Disabled - License Waste" };
  });
  const dupRows = [];
  const covers = { EMSPREMIUM: "SPE_E5", OFFICESUBSCRIPTION: "SPE_E3", AAD_PREMIUM: "SPE_E3" };
  for (const p of active) for (const red of Object.keys(covers)) {
    if (p.licenses.includes(red) && p.licenses.includes(covers[red])) {
      const g = rngFor("dup", p.id, red);
      const overlap = red === "OFFICESUBSCRIPTION" ? 100 : g.pick([100, 100, 88]);
      dupRows.push({
        DisplayName: p.displayName,
        UserPrincipalName: p.upn,
        AccountEnabled: true,
        RedundantSku: red,
        RedundantSkuName: nameOf(red),
        CoveredBySku: covers[red],
        CoveredBySkuName: nameOf(covers[red]),
        SharedPlanCount: red === "EMSPREMIUM" ? 9 : red === "OFFICESUBSCRIPTION" ? 6 : 3,
        OverlapPercent: overlap,
        PriceKnown: true,
        MonthlyWasteEUR: priceOf(red),
        AnnualWasteEUR: Number((priceOf(red) * 12).toFixed(2)),
        Note: overlap === 100 ? "All service plans of the redundant SKU are already included in the covering SKU" : "Most service plans are already included in the covering SKU",
        Status: overlap === 100 ? "OVER-PROVISIONED" : "REVIEW"
      });
    }
  }
  out["Duplicate-License-Assignments.ps1"] = dupRows;
  out["Guest-Licensed-Users.ps1"] = guests.filter((g) => g.licenses.length > 0).map((g) => {
    const l = last(g);
    const d = l ? daysBetween(runDate, l) : null;
    const monthly = g.licenses.reduce((s, k) => s + priceOf(k), 0);
    return {
      DisplayName: g.displayName,
      UserPrincipalName: g.upn,
      Mail: g.mail,
      AccountEnabled: true,
      InvitationState: l ? "Accepted" : "PendingAcceptance",
      LicenseCount: g.licenses.length,
      Licenses: waste(g),
      SkuPartNumbers: g.licenses.join("; "),
      LastSignIn: l ? ymd(l) : "Never",
      DaysSinceSignIn: d,
      CreatedDateTime: ymd(g.createdOn),
      PriceKnown: true,
      MonthlyCostEUR: Number(monthly.toFixed(2)),
      AnnualCostEUR: Number((monthly * 12).toFixed(2)),
      Status: d === null || d >= 90 ? "INACTIVE" : "OVER-PROVISIONED"
    };
  }).sort((a, b) => b.MonthlyCostEUR - a.MonthlyCostEUR || a.DisplayName.localeCompare(b.DisplayName));
  out["Inactive-Copilot-Users.ps1"] = active.filter((p) => p.licenses.includes("Microsoft_365_Copilot")).map((p) => {
    const g = rngFor("copilot", p.id);
    const ago = p.copilotInactive ? 95 + g.int(0, 120) - daysBetween(latest, runDate) : g.int(0, 20);
    return { p, ago };
  }).filter((x) => x.ago > 90).map(({ p, ago }) => ({ ReportRefreshDate: refresh(runDate), UserPrincipalName: p.upn, LastActivityDate: ymd(addDays(runDate, -ago)), DaysSinceLastActivity: ago })).sort((a, b) => a.LastActivityDate.localeCompare(b.LastActivityDate) || a.UserPrincipalName.localeCompare(b.UserPrincipalName));
  out["Inactive-Licensed-Users.ps1"] = active.filter((p) => p.licenses.length > 0 && (last(p) === null ? daysBetween(runDate, p.createdOn) > 90 : (days(p) ?? 0) >= 90)).map((p) => ({
    DisplayName: p.displayName,
    UserPrincipalName: p.upn,
    Department: p.department,
    LastSignIn: last(p) ? iso3(last(p)) : null,
    DaysSinceSignIn: days(p) ?? "Never",
    LicenseCount: p.licenses.length,
    Licenses: p.licenses.join("; "),
    Status: "Inactive - License Waste"
  }));
  out["Inactive-Teams-Users.ps1"] = active.filter((p) => p.licenses.length > 0 && !p.frontline).map((p) => {
    const g = rngFor("teams", p.id, w);
    const d = days(p);
    const inactive = p.teamsInactive || d !== null && d >= 90 || d === null;
    const idle = !inactive && g.chance(0.05);
    if (!inactive && !idle) return null;
    const lastAct = inactive ? d === null ? null : addDays(runDate, -Math.max(d, 90 + g.int(0, 40))) : addDays(runDate, -g.int(10, 60));
    const total = inactive ? 0 : g.int(1, 7);
    return {
      UserPrincipalName: p.upn,
      LastActivityDate: lastAct ? ymd(lastAct) : "Never",
      DaysSinceLastActivity: lastAct ? daysBetween(runDate, lastAct) : null,
      TeamChatMessages: inactive ? 0 : g.int(0, 3),
      PrivateChatMessages: inactive ? 0 : g.int(0, 3),
      Calls: 0,
      Meetings: inactive ? 0 : g.int(0, 2),
      TotalInteractions: total,
      ReportPeriod: "D90",
      ReportRefreshDate: refresh(runDate),
      Status: inactive ? "INACTIVE" : "IDLE"
    };
  }).filter(Boolean).sort((a, b) => a.TotalInteractions - b.TotalInteractions || a.UserPrincipalName.localeCompare(b.UserPrincipalName));
  out["Licensed-Shared-Mailboxes.ps1"] = dir.shared.filter((s) => s.licensed).map((s) => ({
    ReportRefreshDate: refresh(runDate),
    UserPrincipalName: s.smtp,
    Storage: s.sizeBytes,
    LastActivityDate: s.lastLogonDaysAgo === null ? null : ymd(addDays(runDate, -agoAt(s.lastLogonDaysAgo, latest, runDate))),
    Enabled: s.signInEnabled,
    Licenses: s.licensed
  }));
  out["Licenses-Report.ps1"] = licensesReport(world, w);
  out["Underutilized-Licensed-Users.ps1"] = active.filter((p) => !p.frontline && (p.licenses.includes("SPE_E3") || p.licenses.includes("SPE_E5")) && rngFor("under", p.id).chance(0.14)).map((p) => {
    const g = rngFor("under", p.id, "row");
    const lastAct = addDays(runDate, -g.int(2, 40));
    return { ReportRefreshDate: refresh(runDate), UserPrincipalName: p.upn, LastActivationDate: ymd(addDays(p.createdOn, g.int(1, 30))), LastActivityDate: ymd(lastAct), ReportPeriod: "D180", Licenses: p.licenses.join("; ") };
  });
  out["Empty-Distribution-Groups.ps1"] = dir.dls.filter((d) => d.members === 0 || d.owners.length === 0).map((d) => ({
    DisplayName: d.name,
    PrimarySmtpAddress: d.smtp,
    GroupType: "Universal",
    RecipientTypeDetails: "MailUniversalDistributionGroup",
    MemberCount: d.members,
    OwnerCount: d.owners.length,
    Owners: d.owners.join("; "),
    NoMembers: d.members === 0,
    NoOwners: d.owners.length === 0,
    MemberFetchError: null,
    HiddenFromGAL: d.hidden,
    WhenCreated: iso3(d.created),
    WhenChanged: iso3(d.changed)
  }));
  out["Enterprise-Apps-Audit.ps1"] = dir.entApps.map((a) => ({
    "Enterprise App Name": a.name,
    ObjID: a.id,
    AppId: a.appId,
    SSOUrl: a.ssoUrl,
    LastSignIn: a.lastSignInDaysAgo === null ? null : dmy(addDays(runDate, -agoAt(a.lastSignInDaysAgo, latest, runDate))),
    "Assignment Required": a.assignmentRequired,
    "Member Count": a.members,
    AppOwners: a.owners.join(","),
    CreatedOn: dmy(a.createdOn)
  }));
  out["Enterprise-Apps-Inactive.ps1"] = dir.entApps.filter((a) => a.lastSignInDaysAgo === null || agoAt(a.lastSignInDaysAgo, latest, runDate) >= 90).map((a) => ({
    EnterpriseAppName: a.name,
    ObjID: a.id,
    AppId: a.appId,
    SSOUrl: a.ssoUrl,
    LastSignIn: a.lastSignInDaysAgo === null ? "Error" : dmy(addDays(runDate, -agoAt(a.lastSignInDaysAgo, latest, runDate))),
    SCIMStatus: a.scim,
    AssignmentRequired: a.assignmentRequired,
    MemberCount: a.members,
    AppOwners: a.owners.join(","),
    CreatedOn: dmy(a.createdOn)
  }));
  out["Groups-Without-Owner.ps1"] = dir.groups.filter((g) => g.owners.length === 0).map((g) => ({ DisplayName: g.name, GroupId: g.id, Mail: g.mail, GroupTypes: g.types, CreatedDateTime: iso3(g.created), OwnerCount: 0, Risk: "No owner - governance risk" }));
  out["Guest-User-Audit.ps1"] = guests.map((g) => {
    const l = last(g);
    const stale = l === null || daysBetween(runDate, l) > 180;
    return {
      DisplayName: g.displayName,
      Email: g.mail,
      UserPrincipalName: g.upn,
      CreatedDateTime: iso3(g.createdOn),
      LastSignIn: l ? iso3(l) : null,
      ExternalUserState: l ? "Accepted" : "PendingAcceptance",
      DaysSinceCreation: daysBetween(runDate, g.createdOn),
      IsStale: stale,
      Recommendation: l === null ? "Never signed in - consider removing" : stale ? "Inactive 180+ days - review" : "Active - no action needed"
    };
  });
  out["Inactive-Shared-Mailboxes.ps1"] = dir.shared.filter((s) => s.lastLogonDaysAgo === null || agoAt(s.lastLogonDaysAgo, latest, runDate) >= 90).map((s) => {
    const act = s.lastLogonDaysAgo === null ? null : addDays(runDate, -agoAt(s.lastLogonDaysAgo, latest, runDate));
    return {
      DisplayName: s.name,
      UserPrincipalName: s.smtp,
      CreatedDate: ymd(s.createdOn),
      LastActivityDate: act ? ymd(act) : null,
      ItemCount: s.items,
      StorageUsedMB: Math.round(s.sizeBytes / 1024 ** 2),
      LastMailReceived: s.lastMailInDaysAgo === null ? null : iso3(addDays(runDate, -agoAt(s.lastMailInDaysAgo, latest, runDate))),
      LastMailSent: s.lastMailOutDaysAgo === null ? null : iso3(addDays(runDate, -agoAt(s.lastMailOutDaysAgo, latest, runDate))),
      MailboxType: "shared"
    };
  });
  out["Inactive-Users.ps1"] = active.filter((p) => last(p) === null ? daysBetween(runDate, p.createdOn) > 90 : (days(p) ?? 0) >= 90).map((p) => {
    const l = last(p);
    const nonInt = l ? addDays(l, rngFor("ni", p.id).int(0, 20)) : null;
    const any = l && nonInt ? nonInt > l ? nonInt : l : null;
    return { DisplayName: p.displayName, UserPrincipalName: p.upn, Department: p.department, LastInteractive: l ? iso3(l) : null, LastNonInteractive: nonInt ? iso3(nonInt) : null, LastAnyActivity: any ? iso3(any) : null, DaysSinceActivity: any ? daysBetween(runDate, any) : "Never", Status: "Inactive (>=90 days or never)" };
  });
  out["Non-Admin-Privileged-Users.ps1"] = dir.privileged.filter((x) => !/admin/i.test(x.person.displayName) && !world.admins.includes(x.person)).map((x) => ({
    DisplayName: x.person.displayName,
    UserPrincipalName: x.person.upn,
    AssignedRole: x.role,
    RoleId: x.roleId,
    PrincipalId: x.person.id,
    AssignmentType: x.type,
    PIMScheduleInfo: x.type === "PIM Eligible" ? x.expires ? `Expires: ${iso3(x.expires)}` : "No expiry" : "N/A",
    Status: "Non-Admin User with Privileged Role"
  }));
  out["Shared-Mailboxes-Without-Delegates.ps1"] = dir.shared.filter((s) => s.delegates.length === 0).map((s) => {
    const elsewhere = s.sendAs.length > 0 || s.signInEnabled;
    return {
      DisplayName: s.name,
      PrimarySmtpAddress: s.smtp,
      WhenCreated: iso3(s.createdOn),
      FullAccessPermissions: "",
      SendAsPermissions: s.sendAs.join("; "),
      SendOnBehalfPermissions: "",
      ForwardingAddress: s.forwarding,
      InboxRuleCount: s.rules,
      Status: elsewhere ? "No direct delegates but access exists elsewhere" : "No access of any kind - fully abandoned"
    };
  });
  out["Unlicensed-Users.ps1"] = active.filter((p) => p.licenses.length === 0 && daysBetween(runDate, p.createdOn) > 0).map((p) => ({
    DisplayName: p.displayName,
    UserPrincipalName: p.upn,
    Department: p.department,
    JobTitle: p.jobTitle,
    CreatedDateTime: iso3(p.createdOn),
    AccountEnabled: true,
    LicenseCount: 0
  }));
  const auditRows = [];
  for (const a of dir.apps) {
    const owners = a.owners.join("; ");
    const cred = (type, s) => {
      const d = daysBetween(s.end, runDate);
      auditRows.push({ DisplayName: a.displayName, AppId: a.appId, CreatedDateTime: dmy(a.createdOn), CredentialType: type, CredentialName: s.name, ExpiryDate: dmy(s.end), DaysUntilExpiry: d, SignInAudience: a.audience, Owners: owners, Status: d < 0 ? "EXPIRED" : d < 30 ? "Expiring soon" : "OK" });
    };
    a.secrets.forEach((s) => cred("Secret", s));
    a.certs.forEach((c) => cred("Certificate", c));
    if (a.secrets.length + a.certs.length === 0) auditRows.push({ DisplayName: a.displayName, AppId: a.appId, CreatedDateTime: dmy(a.createdOn), CredentialType: null, CredentialName: null, ExpiryDate: null, DaysUntilExpiry: null, SignInAudience: a.audience, Owners: owners, Status: "No credentials" });
  }
  out["App-Registration-Audit.ps1"] = auditRows.filter((r) => existsAt({ createdOn: new Date(r.CreatedDateTime.split(".").reverse().join("-")) }, runDate));
  out["App-Registration-Permissions.ps1"] = dir.apps.map((a) => ({
    DisplayName: a.displayName,
    AppId: a.appId,
    CreatedOn: dmy(a.createdOn),
    ApplicationPermissions: a.appPerms.join("; "),
    DelegatePermissions: a.delegatedPerms.join("; "),
    CertificateCount: a.certs.length,
    SecretCount: a.secrets.length,
    ApplicationIdUri: a.idUri,
    LastSignIn: a.lastSignInDaysAgo === null ? null : dmy(addDays(runDate, -agoAt(a.lastSignInDaysAgo, latest, runDate)))
  }));
  out["Enabled-Shared-Mailboxes.ps1"] = dir.shared.filter((s) => s.signInEnabled).map((s) => ({
    ReportRefreshDate: refresh(runDate),
    UserPrincipalName: s.smtp,
    Storage: s.sizeBytes,
    LastActivityDate: s.lastLogonDaysAgo === null ? null : ymd(addDays(runDate, -agoAt(s.lastLogonDaysAgo, latest, runDate))),
    Enabled: true
  }));
  out["Exchange-Service-Principals.ps1"] = dir.apps.filter((a) => a.appPerms.some((p) => p === "Mail.Send") || /graph|crm|backup/.test(a.displayName)).slice(0, 5).flatMap((a) => {
    const roles = [["Application Mail.Send", "Mail Recipients", null], ["Application Mail.Read", "Mail Recipients", null]];
    return roles.slice(0, a.displayName.includes("graph") ? 2 : 1).map(([role, , scope], i) => ({
      ApplicationDisplayName: a.displayName,
      AppId: a.appId,
      ServicePrincipalObjectId: a.spId,
      AssignmentName: `${role.replace("Application ", "")}-${a.displayName}-${i}`,
      RoleAssignee: a.spId,
      Role: role,
      MatchedRecipients: i === 0 ? `Shared mailbox <${dirShared(dir, 0)}>` : "",
      Enabled: true,
      RecipientWriteScope: scope ?? "None",
      ConfigWriteScope: "None",
      CustomRecipientWriteScope: scope ? "Scoped" : null,
      CustomConfigWriteScope: null,
      ScopeRecipientFilter: scope ? "Department -eq 'Sales'" : null,
      ScopeExclusive: false
    }));
  });
  out["Risky-Sign-Ins.ps1"] = riskySignIns(world, w);
  return out;
}
var dirShared = (dir, i) => dir.shared[i]?.smtp ?? "";
function licensesReport(world, w) {
  const people = world.people.filter((p) => existsAt(p, world.runDates[w]));
  const spare = { SPE_E3: 8, SPE_E5: 3, SPE_F1: 6, Microsoft_365_Copilot: 0, POWER_BI_PRO: 4, AAD_PREMIUM_P2: 2, EMSPREMIUM: 3, OFFICESUBSCRIPTION: 3, AAD_PREMIUM: 2, EXCHANGESTANDARD: 4 };
  const shared = { EXCHANGESTANDARD: 2, SPE_E3: 1 };
  const rows = Object.keys(SKU).map((sku) => {
    const used = people.filter((p) => p.licenses.includes(sku)).length + (shared[sku] ?? 0);
    const purchased = used + spare[sku];
    const unit = priceOf(sku);
    const r2 = (n) => Number(n.toFixed(2));
    return {
      LicenseName: nameOf(sku),
      SkuPartNumber: sku,
      PriceKnown: true,
      UnitPriceEUR: unit,
      LicensesPurchased: purchased,
      LicensesUsed: used,
      LicensesUnused: purchased - used,
      UtilizationPercent: purchased ? Number((used / purchased * 100).toFixed(1)) : 0,
      MonthlyTotalEUR: r2(unit * purchased),
      MonthlyUsedCostEUR: r2(unit * used),
      MonthlyWastedCostEUR: r2(unit * (purchased - used)),
      AnnualTotalEUR: r2(unit * purchased * 12),
      AnnualUsedCostEUR: r2(unit * used * 12),
      AnnualWastedCostEUR: r2(unit * (purchased - used) * 12),
      CapabilityStatus: "Enabled"
    };
  }).sort((a, b) => b.MonthlyTotalEUR - a.MonthlyTotalEUR);
  const sum = (k) => rows.reduce((s, r) => s + Number(r[k]), 0);
  rows.push({
    LicenseName: "** TOTAL **",
    SkuPartNumber: "",
    PriceKnown: true,
    UnitPriceEUR: null,
    LicensesPurchased: sum("LicensesPurchased"),
    LicensesUsed: sum("LicensesUsed"),
    LicensesUnused: sum("LicensesUnused"),
    UtilizationPercent: null,
    MonthlyTotalEUR: Number(sum("MonthlyTotalEUR").toFixed(2)),
    MonthlyUsedCostEUR: Number(sum("MonthlyUsedCostEUR").toFixed(2)),
    MonthlyWastedCostEUR: Number(sum("MonthlyWastedCostEUR").toFixed(2)),
    AnnualTotalEUR: Number(sum("AnnualTotalEUR").toFixed(2)),
    AnnualUsedCostEUR: Number(sum("AnnualUsedCostEUR").toFixed(2)),
    AnnualWastedCostEUR: Number(sum("AnnualWastedCostEUR").toFixed(2)),
    CapabilityStatus: ""
  });
  return rows;
}
function riskySignIns(world, w) {
  const g = rngFor("risky", w);
  const targets = world.members.filter((p) => p.enabled && p.activity === "daily").slice(10, 10 + g.int(2, 4));
  const places = ["Lagos, Nigeria", "Moscow, Russia", "Sao Paulo, Brazil", "Hanoi, Vietnam", "Bucharest, Romania"];
  return targets.map((p) => ({
    UserDisplayName: p.displayName,
    UserPrincipalName: p.upn,
    RiskLevel: g.pick(["high", "medium", "medium"]),
    RiskState: "atRisk",
    IPAddress: `${g.pick([41, 102, 185, 91, 197])}.${g.int(10, 250)}.${g.int(1, 250)}.${g.int(2, 250)}`,
    Location: g.pick(places),
    CreatedDateTime: iso3(addDays(world.runDates[w], -g.int(0, 6))),
    Status: "Needs review"
  }));
}

// scripts/demo/governance.ts
var OWNER = "8e3af657-a8ff-443c-a75c-2fe8c4bcb635";
var CONTRIBUTOR = "b24988ac-6180-42a0-ab88-20f7382dd24c";
var UAA = "18d7d88d-d35e-4fb5-a5c3-7773c20a72d9";
var RBAC_ADMIN = "f58310d9-a9f6-439a-9e8d-f62e7b41a168";
var isoLong = (d) => d.toISOString().replace("Z", "0000Z").replace(/(\.\d{3})0000Z$/, "$10000Z");
var life = (world, key, resolved = 0.22, added = 0.15) => findingLife(rngFor("gov", key), world.runDates.length, resolved, added);
var MG = "mg-azpilot-root";
function scopeOf(world, g, kind, rg) {
  const sub = rg?.sub ?? g.pick(world.subs);
  switch (kind) {
    case "Tenant root":
      return { type: kind, scope: "/", subId: "" };
    case "Management group":
      return { type: kind, scope: `/providers/Microsoft.Management/managementGroups/${MG}`, subId: "" };
    case "Subscription":
      return { type: kind, scope: `/subscriptions/${sub.id}`, subId: sub.id };
    case "Resource group": {
      const r = rg ?? g.pick(world.rgs.filter((x) => x.sub.id === sub.id));
      return { type: kind, scope: `/subscriptions/${r.sub.id}/resourceGroups/${r.name}`, subId: r.sub.id };
    }
    default: {
      const r = rg ?? g.pick(world.rgs);
      return { type: "Resource", scope: `/subscriptions/${r.sub.id}/resourceGroups/${r.name}/providers/Microsoft.KeyVault/vaults/kv-${r.app.toLowerCase().replace(/ /g, "")}-prod-weu-01`, subId: r.sub.id };
    }
  }
}
var assignmentId = (s, id) => `${s.scope === "/" ? "" : s.scope}/providers/Microsoft.Authorization/roleAssignments/${id}`;
function azGovRun(world, dir, w) {
  const out = {};
  const runDate = world.runDates[w];
  const keep = (key, resolved, added) => present(life(world, key, resolved, added), w);
  const created = (key) => addDays(world.latest, -rngFor("gcreated", key).int(30, 1100));
  const subA = world.subs[0], subB = world.subs[1];
  const defAt = (kind, sub = subA) => kind === "mg" ? `/providers/microsoft.management/managementgroups/${MG}` : `/subscriptions/${sub.id}`;
  const polDefs = [
    { name: "azpilot-require-tag-costcenter-audit", display: "AzPilot: Audit resources without a CostCenter tag", cat: "Tags", at: "mg", desc: "Audits resources that do not carry the CostCenter tag." },
    { name: "azpilot-deny-public-ip-legacy", display: "AzPilot (legacy): Deny public IPs on network interfaces", cat: "Network", at: "sub", desc: "Superseded by the landing-zone initiative." },
    { name: "azpilot-allowed-locations-2023", display: "AzPilot: Allowed locations (2023)", cat: "General", at: "mg", desc: "Restrict deployments to West/North Europe." },
    { name: "azpilot-audit-vm-no-backup", display: "AzPilot: Audit VMs without backup", cat: "Backup", at: "sub", desc: "" },
    { name: "azpilot-keyvault-purge-protection", display: "AzPilot: Key Vaults must have purge protection", cat: "Key Vault", at: "mg", desc: "Replaced by a built-in definition." }
  ].filter((d) => keep("pd" + d.name, 0.2, 0.1));
  out["Orphaned-Custom-Policy-Definitions.kql"] = polDefs.map((d) => ({
    Name: d.name,
    DisplayName: d.display,
    Category: d.cat,
    ScopeType: d.at === "mg" ? "Management group" : "Subscription",
    DefinedAt: defAt(d.at, d.name.includes("legacy") ? subB : subA),
    SubscriptionId: d.at === "sub" ? d.name.includes("legacy") ? subB.id : subA.id : "",
    Description: d.desc,
    DefinitionId: `${defAt(d.at, d.name.includes("legacy") ? subB : subA)}/providers/Microsoft.Authorization/policyDefinitions/${d.name}`
  })).sort((a, b) => a.ScopeType.localeCompare(b.ScopeType) || a.DisplayName.localeCompare(b.DisplayName));
  const setDefs = [
    { name: "azpilot-baseline-2022", display: "AzPilot baseline (2022)", cat: "Regulatory Compliance", n: 38 },
    { name: "azpilot-network-hardening-wip", display: "Network hardening (work in progress)", cat: "Network", n: 12 }
  ].filter((d) => keep("ps" + d.name, 0.3, 0));
  out["Orphaned-Custom-Policy-Set-Definitions.kql"] = setDefs.map((d) => ({
    Name: d.name,
    DisplayName: d.display,
    Category: d.cat,
    PolicyCount: d.n,
    ScopeType: "Management group",
    DefinedAt: defAt("mg"),
    SubscriptionId: "",
    Description: "",
    SetDefinitionId: `${defAt("mg")}/providers/Microsoft.Authorization/policySetDefinitions/${d.name}`
  }));
  const gA = new Rng("assign");
  out["Orphaned-Policy-Assignments.kql"] = [
    { name: "a1b2c3d4e5f6", display: "Allowed locations (2023)", rg: "rg-test-1", defn: "azpilot-allowed-locations-2023-old" },
    { name: "b7c8d9e0f1a2", display: "Require tag Owner on resource groups (retired)", rg: "rg-temp-migration-test", defn: "azpilot-require-owner-tag-v1" },
    { name: "c3d4e5f6a7b8", display: "Audit VM SKUs (legacy)", rg: "", defn: "azpilot-vm-sku-audit" }
  ].filter((a) => keep("pa" + a.name, 0.25, 0.1)).map((a) => {
    const rg2 = world.rgs.find((r) => r.name === a.rg);
    const sc = rg2 ? scopeOf(world, gA, "Resource group", rg2) : scopeOf(world, gA, "Subscription");
    return {
      AssignmentName: a.name,
      DisplayName: a.display,
      ScopeType: sc.type,
      Scope: sc.scope,
      SubscriptionId: sc.subId,
      EnforcementMode: "Default",
      MissingDefinitionId: `/subscriptions/${sc.subId}/providers/Microsoft.Authorization/policyDefinitions/${a.defn}`,
      AssignmentId: `${sc.scope}/providers/Microsoft.Authorization/policyAssignments/${a.name}`
    };
  }).sort((a, b) => a.ScopeType.localeCompare(b.ScopeType) || a.DisplayName.localeCompare(b.DisplayName));
  const upn = (p) => p.upn;
  const enrichUser = (p) => ({ PrincipalId: p.id, PrincipalType: "User", PrincipalName: p.displayName, PrincipalUPN: upn(p), PrincipalAppId: "", UserType: p.kind === "guest" ? "Guest" : "Member" });
  const enrichSp = (a) => ({ PrincipalId: a.spId, PrincipalType: "ServicePrincipal", PrincipalName: a.displayName, PrincipalUPN: "", PrincipalAppId: a.appId, UserType: "" });
  const rbacRow = (role, who, sc, key) => {
    const g = rngFor("ra", key);
    return { RoleName: role, ...who, ScopeType: sc.type, Scope: sc.scope, SubscriptionId: sc.subId, CreatedOn: isoLong(created(key)), AssignmentId: assignmentId(sc, g.guid()) };
  };
  const rg = (name) => world.rgs.find((r) => r.name === name);
  const g1 = new Rng("rbac1");
  const guestsHigh = world.guests.filter((g) => g.licenses.length > 0 || g.activity === "weekly").slice(0, 4);
  const guestRoles = [["Contributor", "Resource group", "rg-webshop-prod-weu-001"], ["Contributor", "Resource group", "rg-integration-test-weu-001"], ["Owner", "Resource group", "rg-hackathon-q3-weu-001"], ["Contributor", "Subscription"]];
  out["Guest-Users-With-High-Permissions.kql"] = guestsHigh.map((p, i) => ({ p, role: guestRoles[i] })).filter((x) => keep("gh" + x.p.id, 0.2, 0.1)).map(({ p, role }) => {
    const sc = role[1] === "Subscription" ? scopeOf(world, g1, "Subscription", rg("rg-webshop-prod-weu-001")) : scopeOf(world, g1, role[1], rg(role[2]));
    return rbacRow(role[0], enrichUser(p), sc, "gh" + p.id);
  });
  out["Orphaned-Custom-Role-Definitions.kql"] = [
    { name: "Custom - VM Operator (old)", desc: "Start/stop VMs. Replaced by built-in VM Contributor." },
    { name: "Custom - Storage Key Reader", desc: "List storage account keys." },
    { name: "Custom - Webshop Deployer", desc: "" }
  ].filter((d) => keep("rd" + d.name, 0.25, 0.1)).map((d) => {
    const g = rngFor("role", d.name);
    return { RoleName: d.name, RoleGuid: g.guid(), AssignableScopes: `/subscriptions/${subA.id}`, SubscriptionId: subA.id, Description: d.desc, RoleDefinitionId: `/subscriptions/${subA.id}/providers/Microsoft.Authorization/roleDefinitions/${g.guid()}` };
  }).sort((a, b) => a.RoleName.localeCompare(b.RoleName));
  const roleNames = [["Contributor", CONTRIBUTOR], ["Reader", "acdd72a7-3385-48ef-bd42-f606fba81ae7"], ["Owner", OWNER], ["Virtual Machine Contributor", "9980e02c-c2be-4d73-94e8-173b1dc7cf3c"], ["Storage Blob Data Reader", "2a2b9908-6ea1-4ae2-8e65-a410df84e7d1"]];
  const gOrph = new Rng("orphans");
  const stale = world.members.filter((p) => !p.enabled);
  out["Orphaned-Role-Assignments.kql"] = Array.from({ length: 9 }, (_, i) => i).filter((i) => keep("or" + i, 0.3, 0.1)).map((i) => {
    const [role] = roleNames[i % roleNames.length];
    const kinds = ["Resource group", "Resource group", "Subscription", "Resource", "Resource group"];
    const rgs = world.rgs.filter((r) => r.env !== "Shared");
    const sc = scopeOf(world, gOrph, kinds[i % kinds.length], rgs[i * 3 % rgs.length]);
    const type = i % 3 === 0 ? "ServicePrincipal" : "User";
    return { RoleName: role, PrincipalId: rngFor("orphan", i).guid(), PrincipalType: type, PrincipalExists: "No (deleted)", ScopeType: sc.type, Scope: sc.scope, SubscriptionId: sc.subId, CreatedOn: isoLong(created("or" + i)), AssignmentId: assignmentId(sc, rngFor("orphan-a", i).guid()) };
  });
  void stale;
  const ownerHolders = [
    [world.admins[0], "Subscription"],
    [world.admins[1], "Subscription"],
    [world.admins[2], "Resource group", "rg-hub-network-prod-weu-001"],
    [world.members.find((p) => p.department === "Engineering" && p.enabled), "Resource group", "rg-erp-dev-weu-001"],
    [world.members.filter((p) => p.department === "Engineering" && p.enabled)[1], "Resource group", "rg-crm-dev-weu-001"],
    [world.members.filter((p) => p.department === "Engineering" && p.enabled)[2], "Resource group", "rg-data-platform-dev-weu-001"],
    [world.members.find((p) => !p.enabled), "Resource group", "rg-sandbox-" + world.rgs.find((r) => r.name.startsWith("rg-sandbox-")).name.split("-")[2] + "-001"],
    [dir.apps.find((a) => a.displayName === "azpilot-terraform-sp"), "Subscription"],
    [dir.apps.find((a) => a.displayName === "azpilot-devops-pipeline"), "Resource group", "rg-devops-shared-weu-001"],
    [dir.apps.find((a) => a.displayName === "azpilot-graph-automation"), "Resource group", "rg-monitoring-prod-weu-001"],
    [dir.apps.find((a) => a.displayName === "azpilot-backup-agent"), "Resource group", "rg-backup-prod-weu-001"]
  ];
  const isApp = (x) => "spId" in x;
  const ownerRows = ownerHolders.filter((h, i) => h[0] && keep("ow" + i, 0.2, 0.12)).map((h, i) => {
    const sc = scopeOf(world, g1, h[1], h[2] ? world.rgs.find((r) => r.name === h[2]) ?? world.rgs[0] : void 0);
    return rbacRow("Owner", isApp(h[0]) ? enrichSp(h[0]) : enrichUser(h[0]), sc, "ow" + i);
  });
  out["Owner-Assignments-To-Non-Groups.kql"] = [...ownerRows].sort((a, b) => a.PrincipalType.localeCompare(b.PrincipalType) || a.ScopeType.localeCompare(b.ScopeType) || a.Scope.localeCompare(b.Scope));
  out["Owner-Assignments-To-Service-Principals.kql"] = ownerRows.filter((r) => r.PrincipalType === "ServicePrincipal").sort((a, b) => a.ScopeType.localeCompare(b.ScopeType) || a.Scope.localeCompare(b.Scope));
  const uaaHolders = [world.admins[0], world.admins[3], dir.apps.find((a) => a.displayName === "azpilot-terraform-sp"), world.members.find((p) => p.department === "Finance" && p.enabled)];
  out["UserAccessAdministrator-Assignments-To-Non-Groups.kql"] = uaaHolders.filter((h, i) => h && keep("ua" + i, 0.25, 0.1)).map((h, i) => {
    const sc = scopeOf(world, g1, i === 3 ? "Resource group" : "Subscription", i === 3 ? rg("rg-erp-prod-weu-001") : void 0);
    return rbacRow("User Access Administrator", isApp(h) ? enrichSp(h) : enrichUser(h), sc, "ua" + i);
  }).sort((a, b) => a.PrincipalType.localeCompare(b.PrincipalType) || a.ScopeType.localeCompare(b.ScopeType));
  void runDate;
  void UAA;
  void RBAC_ADMIN;
  return out;
}
var COST_BASE = { Production: [1900, 9200], Shared: [420, 3100], Staging: [160, 1100], Development: [70, 760], Sandbox: [4, 140] };
function rgGovernanceRun(world, dir, w) {
  const days = 90;
  const labelUser = (p) => p.upn;
  const groupLabel = (n) => `${n} (group)`;
  const spLabel = (n) => `${n} (servicePrincipal)`;
  const eng = world.members.filter((p) => p.department === "Engineering" && p.enabled);
  const tf = dir.apps.find((a) => a.displayName === "azpilot-terraform-sp");
  const pipe = dir.apps.find((a) => a.displayName === "azpilot-devops-pipeline");
  return world.rgs.map((rg) => {
    const g = rngFor("rggov", rg.name);
    const untagged = Object.keys(rg.tags).length === 0;
    const base = COST_BASE[rg.env] ?? [50, 400];
    const cost = untagged ? g.float(0, 38, 2) : Number((g.float(base[0], base[1], 2) * (1 + (w - world.runDates.length / 2) * 4e-3 * g.float(-1, 1, 3))).toFixed(2));
    const tagOwner = rg.tags.Owner ? world.people.find((p) => p.upn === rg.tags.Owner) : void 0;
    const touchers = /* @__PURE__ */ new Set();
    if (tagOwner) touchers.add(labelUser(tagOwner));
    if (!untagged || g.chance(0.6)) g.sample(eng, g.int(0, 3)).forEach((p) => touchers.add(labelUser(p)));
    if (untagged) touchers.clear();
    const owners = /* @__PURE__ */ new Set(), contributors = /* @__PURE__ */ new Set(), uaa = /* @__PURE__ */ new Set(), customUsers = /* @__PURE__ */ new Set(), customRoles = /* @__PURE__ */ new Set();
    world.admins.slice(0, 2).forEach((p) => owners.add(labelUser(p)));
    owners.add(groupLabel("sg-azure-platform-owners"));
    if (rg.env === "Sandbox" && tagOwner) owners.add(labelUser(tagOwner));
    contributors.add(groupLabel(`sg-azure-${rg.sub.short}-contributors`));
    if (rg.env !== "Sandbox") contributors.add(spLabel(pipe.displayName));
    if (rg.sub.short !== "sandbox") uaa.add(spLabel(tf.displayName));
    if (rg.app === "Webshop" || rg.app === "ERP") {
      customUsers.add(groupLabel("sg-webshop-deployers"));
      customRoles.add("Custom - Webshop Deployer");
    }
    const sorted = (s) => [...s].sort((a, b) => a.localeCompare(b)).join(";");
    return {
      SubscriptionName: rg.sub.name,
      SubscriptionId: rg.sub.id,
      ResourceGroupName: rg.name,
      Location: rg.location,
      ProvisioningState: "Succeeded",
      Tags: Object.entries(rg.tags).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join(";"),
      PotentialOwners: [...touchers].sort().join(";"),
      OwnerRoleUsers: sorted(owners),
      ContributorRoleUsers: sorted(contributors),
      UserAccessAdministratorRoleUsers: sorted(uaa),
      CustomWriteRoleUsers: sorted(customUsers),
      CustomWriteRoleNames: sorted(customRoles),
      MonthlyCost: cost,
      ActivityLogDaysAnalysed: days
    };
  });
}

// scripts/demo/entra.ts
var SKU_ID = {
  SPE_E3: "05e9a617-0261-4cee-bb44-138d3ef5d965",
  SPE_E5: "06ebc4ee-1bb5-47dd-8120-11324bc54e06",
  SPE_F1: "66b55226-6b4f-492c-910c-a3b7a3c9d993",
  Microsoft_365_Copilot: "639dec6b-bb19-468b-871c-c5c441c4b0cb",
  POWER_BI_PRO: "f8a1db68-be16-40ed-86d5-cb42ce701560",
  AAD_PREMIUM_P2: "84a661c4-e949-4bd2-a560-ed7766fcaf2b",
  EMSPREMIUM: "b05e124f-c7cc-45a0-a6aa-8cf78c946968",
  OFFICESUBSCRIPTION: "c2273bd0-dff7-4215-9ef5-2c7bcfb06425",
  AAD_PREMIUM: "078d2b04-f1bd-4111-bbd4-b4b1b354cef4",
  EXCHANGESTANDARD: "4b9405b0-7788-4568-add1-99614e613b69"
};
var UNAVAILABLE = {
  "Identity/B2CUserFlows": "Resource not found for the segment 'b2cUserFlows'.",
  "Identity/UserFlows": "Resource not found for the segment 'userFlows'.",
  "IdentityGovernance/AccessReviews": "Attempted to perform an unauthorized operation.",
  "IdentityGovernance/EntitlementManagement/AccessPackages": "User is not authorized to perform the operation. Reason: Unauthorized",
  "IdentityGovernance/EntitlementManagement/ConnectedOrganizations": "HTTP 403",
  "IdentityGovernance/EntitlementManagement/Settings": "User is not authorized to perform the operation. Reason: The caller is not authorized.",
  "RoleManagement/CloudPC/RoleAssignments": "Access is denied to the requested resource.",
  "RoleManagement/CloudPC/RoleDefinitions": "Access is denied to the requested resource.",
  "RoleManagement/DeviceManagement/RoleAssignments": "Application is not authorized to perform this operation. Application must have one of the following scopes: RoleManagement.Read.All, RoleManagement.Read.DeviceManagement, DeviceManagementRBAC.Read.All",
  "RoleManagement/DeviceManagement/RoleDefinitions": "Application is not authorized to perform this operation. Application must have one of the following scopes: RoleManagement.Read.All, RoleManagement.Read.DeviceManagement, DeviceManagementRBAC.Read.All"
};
var iso4 = (d) => d.toISOString().replace(/\.\d{3}Z$/, "Z");
var ref = (p) => ({ id: p.id, userPrincipalName: p.upn, displayName: p.displayName });
var after = (c, fraction) => c.w >= Math.max(1, Math.round((c.weeks - 1) * fraction));
var builders = {
  "Organization/Organization": (c) => {
    const w = c.world;
    return [{
      id: w.tenantId,
      deletedDateTime: null,
      businessPhones: [],
      city: "Amsterdam",
      country: "Netherlands",
      countryLetterCode: "NL",
      displayName: w.tenantName,
      isMultipleDataLocationsForServicesEnabled: null,
      marketingNotificationEmails: [],
      onPremisesLastSyncDateTime: null,
      onPremisesSyncEnabled: null,
      postalCode: "1011 AB",
      preferredLanguage: "en",
      securityComplianceNotificationMails: [],
      securityComplianceNotificationPhones: [],
      state: "NH",
      street: "Keizersgracht 123",
      technicalNotificationMails: [`it-alerts@${w.domain}`],
      tenantType: "AAD",
      createdDateTime: iso4(addDays(w.latest, -1480)),
      directorySizeQuota: { used: 4210 + c.w * 7 + c.key("dq").int(0, 5), total: 5e4 },
      assignedPlans: [{ assignedDateTime: iso4(addDays(w.latest, -900)), capabilityStatus: "Enabled", service: "exchange", servicePlanId: c.key("ap1").guid() }, { assignedDateTime: iso4(addDays(w.latest, -900)), capabilityStatus: "Enabled", service: "MicrosoftOffice", servicePlanId: c.key("ap2").guid() }],
      provisionedPlans: [{ capabilityStatus: "Enabled", provisioningStatus: "Success", service: "exchange" }, { capabilityStatus: "Enabled", provisioningStatus: "Success", service: "SharePoint" }],
      verifiedDomains: [{ capabilities: "Email, OfficeCommunicationsOnline", isDefault: false, isInitial: true, name: w.domain, type: "Managed" }]
    }];
  },
  "Domains": (c) => {
    const w = c.world;
    const d = (id, isDefault, isInitial = false) => ({ id, authenticationType: "Managed", availabilityStatus: null, isAdminManaged: true, isDefault, isInitial, isRoot: !id.startsWith("shop."), isVerified: true, passwordNotificationWindowInDays: 14, passwordValidityPeriodInDays: 2147483647, supportedServices: ["Email", "OfficeCommunicationsOnline"], state: null });
    return [d(w.domain, false, true), d(`${w.tenantName.toLowerCase()}-demo.example`, true), ...after(c, 0.7) ? [d(`shop.${w.tenantName.toLowerCase()}-demo.example`, false)] : []];
  },
  "SubscribedSkus": (c) => licensesReport(c.world, c.w).filter((r) => r.SkuPartNumber).map((r) => ({
    id: `${c.world.tenantId}_${SKU_ID[r.SkuPartNumber]}`,
    capabilityStatus: "Enabled",
    consumedUnits: r.LicensesUsed,
    skuId: SKU_ID[r.SkuPartNumber],
    skuPartNumber: r.SkuPartNumber,
    appliesTo: "User",
    prepaidUnits: { enabled: r.LicensesPurchased, suspended: 0, warning: 0, lockedOut: 0 },
    servicePlans: [{ servicePlanId: c.key("sp" + r.SkuPartNumber).guid(), servicePlanName: `${r.SkuPartNumber}_BASE`, provisioningStatus: "Success", appliesTo: "User" }]
  })),
  "DirectoryRoles": (c) => Object.entries(ROLE_IDS).map(([name, tpl]) => {
    const members = c.dir.privileged.filter((p) => p.role === name && p.type === "Active (Permanent)").map((p) => ref(p.person));
    if (name === "Security Administrator" && after(c, 0.6)) members.push(ref(c.world.members.filter((p) => p.enabled && p.department === "Engineering")[3]));
    return { id: c.key("role" + name).guid(), deletedDateTime: null, description: `Can manage ${name.replace(" Administrator", "").toLowerCase()} settings.`, displayName: name, roleTemplateId: tpl, Members: members, ScopedMembers: [] };
  }),
  "Policies/IdentitySecurityDefaultsEnforcementPolicy": (c) => ({ id: c.key("sd").guid(), displayName: "Security Defaults", description: "Security defaults is a set of basic identity security mechanisms recommended by Microsoft.", isEnabled: false }),
  "Policies/AuthorizationPolicy": (c) => [{
    id: "authorizationPolicy",
    displayName: "Authorization Policy",
    description: "Used to manage authorization related settings across the company.",
    allowInvitesFrom: after(c, 0.4) ? "adminsAndGuestInviters" : "everyone",
    allowedToSignUpEmailBasedSubscriptions: true,
    allowedToUseSSPR: true,
    allowEmailVerifiedUsersToJoinOrganization: false,
    allowUserConsentForRiskyApps: null,
    blockMsolPowerShell: after(c, 0.8),
    guestUserRoleId: "10dae51f-b6af-4016-8d66-8c2a99b929b3",
    defaultUserRolePermissions: { allowedToCreateApps: !after(c, 0.5), allowedToCreateSecurityGroups: true, allowedToCreateTenants: false, allowedToReadBitlockerKeysForOwnedDevice: true, allowedToReadOtherUsers: true, permissionGrantPoliciesAssigned: after(c, 0.3) ? ["ManagePermissionGrantsForSelf.microsoft-user-default-low"] : ["ManagePermissionGrantsForSelf.microsoft-user-default-legacy"] }
  }],
  "Policies/AdminConsentRequestPolicy": (c) => ({ id: c.key("acr").guid(), isEnabled: true, notifyReviewers: true, remindersEnabled: true, requestDurationInDays: 30, version: after(c, 0.5) ? 2 : 1, reviewers: [{ query: `/users/${c.world.admins[0].id}`, queryType: "MicrosoftGraph", queryRoot: null }] }),
  "Policies/PermissionGrantPolicies": () => [
    { id: "microsoft-all-application-permissions", deletedDateTime: null, displayName: "All application permissions", description: "Includes all application permissions (app roles), for all APIs.", excludes: [], includes: [] },
    { id: "microsoft-user-default-low", deletedDateTime: null, displayName: "Microsoft User Default Low", description: "Allows users to consent to low-impact permissions from verified publishers.", excludes: [], includes: [] },
    { id: "microsoft-user-default-legacy", deletedDateTime: null, displayName: "Microsoft User Default Legacy", description: "Allows users to consent to all permissions that do not require admin consent.", excludes: [], includes: [] }
  ],
  "Policies/ExternalIdentitiesPolicy": () => ({ allowDeletedIdentitiesDataRemoval: false, allowExternalIdentitiesToLeave: true }),
  "Policies/CrossTenantAccessPolicy": (c) => ({ displayName: "CrossTenantAccessPolicy", allowedCloudEndpoints: [], definition: null, tenantId: c.world.tenantId }),
  "Policies/CrossTenantAccessPolicy/Default": () => ({ isServiceDefault: false, b2bCollaborationInbound: { usersAndGroups: { accessType: "allowed", targets: [{ target: "AllUsers", targetType: "user" }] }, applications: { accessType: "allowed", targets: [{ target: "AllApplications", targetType: "application" }] } }, b2bCollaborationOutbound: { usersAndGroups: { accessType: "allowed", targets: [{ target: "AllUsers", targetType: "user" }] } }, inboundTrust: { isMfaAccepted: false, isCompliantDeviceAccepted: false, isHybridAzureADJoinedDeviceAccepted: false }, tenantRestrictions: null }),
  "Policies/CrossTenantAccessPolicy/Partners": (c) => [{ tenantId: c.key("partner").guid(), isServiceProvider: false, isInMultiTenantOrganization: false, inboundTrust: { isMfaAccepted: true, isCompliantDeviceAccepted: false, isHybridAzureADJoinedDeviceAccepted: false }, b2bCollaborationInbound: null }],
  "Identity/Conditional/AccessPolicies": (c) => conditionalAccess(c),
  "Identity/Conditional/NamedLocations": (c) => [
    {
      "@odata.type": "#microsoft.graph.ipNamedLocation",
      id: c.key("nl1").guid(),
      displayName: "Corporate offices",
      createdDateTime: iso4(addDays(c.world.latest, -640)),
      modifiedDateTime: iso4(addDays(c.world.latest, after(c, 0.6) ? -14 : -300)),
      isTrusted: true,
      ipRanges: [{ "@odata.type": "#microsoft.graph.iPv4CidrRange", cidrAddress: "203.0.113.0/27" }, { "@odata.type": "#microsoft.graph.iPv4CidrRange", cidrAddress: "198.51.100.64/28" }, ...after(c, 0.6) ? [{ "@odata.type": "#microsoft.graph.iPv4CidrRange", cidrAddress: "192.0.2.128/28" }] : []]
    },
    { "@odata.type": "#microsoft.graph.countryNamedLocation", id: c.key("nl2").guid(), displayName: "Allowed countries", createdDateTime: iso4(addDays(c.world.latest, -610)), modifiedDateTime: iso4(addDays(c.world.latest, -610)), countriesAndRegions: ["NL", "PL", "DE", "BE", "CZ", "SE"], includeUnknownCountriesAndRegions: false, countryLookupMethod: "clientIpAddress" },
    { "@odata.type": "#microsoft.graph.ipNamedLocation", id: c.key("nl3").guid(), displayName: "Azure DevOps hosted agents", createdDateTime: iso4(addDays(c.world.latest, -230)), modifiedDateTime: iso4(addDays(c.world.latest, -230)), isTrusted: false, ipRanges: [{ "@odata.type": "#microsoft.graph.iPv4CidrRange", cidrAddress: "20.50.64.0/24" }] }
  ],
  "IdentityGovernance/TermsOfUse/Agreements": (c) => [{ id: c.key("tou").guid(), displayName: "AzPilot acceptable use policy", isViewingBeforeAcceptanceRequired: true, isPerDeviceAcceptanceRequired: false, userReacceptRequiredFrequency: "P180D", termsExpiration: null }],
  "AdministrativeUnits": (c) => [
    { id: c.key("au1").guid(), displayName: "Warehouse & Retail", description: "Frontline staff, managed by regional helpdesk", isMemberManagementRestricted: false, membershipType: "dynamic", membershipRule: '(user.department -eq "Warehouse") or (user.department -eq "Retail Stores")', Members: c.world.members.filter((p) => p.frontline && p.enabled).slice(0, 12).map((p) => ({ id: p.id })), ScopedRoleMembers: [{ id: c.key("sr1").guid(), roleId: ROLE_IDS["Helpdesk Administrator"], roleMemberInfo: ref(c.world.members.find((p) => p.department === "Customer Support" && p.enabled)) }], Extensions: [] },
    { id: c.key("au2").guid(), displayName: "Engineering", description: "", isMemberManagementRestricted: true, membershipType: null, membershipRule: null, Members: [], ScopedRoleMembers: [], Extensions: [] }
  ],
  "Groups": (c) => groups(c),
  "GroupSettings": (c) => [{ id: c.key("gs").guid(), displayName: "Group.Unified", templateId: "62375ab9-6b52-47ed-826b-58e47e0e304b", values: [{ name: "EnableGroupCreation", value: "false" }, { name: "GroupCreationAllowedGroupId", value: c.key("gcg").guid() }, { name: "AllowGuestsToBeGroupOwner", value: "false" }, { name: "AllowToAddGuests", value: "true" }] }],
  "Applications": (c) => applications(c),
  "ServicePrincipals": (c) => servicePrincipals(c),
  "Admin/Teams/settings": (c) => ({ id: "teamwork", isOrganizationalMessagingEnabled: true, region: "EMEA", workforceIntegrations: [] }),
  "Admin/Sharepoint/settings": () => ({ sharingCapability: "externalUserSharingOnly", sharingDomainRestrictionMode: "none", allowedDomainListForSyncApp: [], isSiteCreationEnabled: true, isSyncButtonHiddenOnPersonalSite: false, tenantDefaultTimezone: "(UTC+01:00) Amsterdam, Berlin, Bern, Rome, Stockholm, Vienna", deletedUserPersonalSiteRetentionPeriodInDays: 365, idleSessionSignOut: { isEnabled: true, warnAfterInSeconds: 3300, signOutAfterInSeconds: 3600 } }),
  "RoleManagement/Directory/RoleDefinitions": () => Object.entries(ROLE_IDS).map(([name, id]) => ({
    id,
    description: `Can manage ${name.replace(" Administrator", "").toLowerCase()} settings.`,
    displayName: name,
    isBuiltIn: true,
    isEnabled: true,
    resourceScopes: ["/"],
    templateId: id,
    version: "1",
    rolePermissions: [{ allowedResourceActions: [`microsoft.directory/${name.split(" ")[0].toLowerCase()}/allProperties/read`, `microsoft.directory/${name.split(" ")[0].toLowerCase()}/basic/update`], condition: null }]
  })),
  "RoleManagement/Directory/RoleAssignments": (c) => directoryAssignments(c),
  "RoleManagement/Directory/RoleAssignmentScheduleInstances": (c) => directoryAssignments(c).filter((_, i) => i % 3 !== 2).map((a) => ({ id: `${a.principalId}_${a.roleDefinitionId}_${c.key("sched" + a.id).hex(6)}`, principalId: a.principalId, roleDefinitionId: a.roleDefinitionId, directoryScopeId: "/", appScopeId: null, startDateTime: iso4(addDays(c.world.latest, -400)), endDateTime: null, memberType: "Direct", assignmentType: "Assigned", principal: a.principal })),
  "Reports/AuthenticationMethods/UsersRegisteredByFeature/report": (c) => {
    const members = c.world.members.filter((p) => p.enabled);
    const n = (f) => Math.round(members.length * f);
    return { userRegistrationFeatureSummary: { totalUserCount: members.length, userRoles: "all", userTypes: "all", userRegistrationFeatureCounts: [{ feature: "ssprRegistered", userCount: n(0.88) }, { feature: "ssprEnabled", userCount: n(0.92) }, { feature: "ssprCapable", userCount: n(0.86) }, { feature: "passwordlessCapable", userCount: n(0.21 + c.w * 0.012) }, { feature: "mfaCapable", userCount: n(0.91 + c.w * 4e-3) }] } };
  }
};
var AUTH = "Policies/AuthenticationMethodsPolicy/AuthenticationMethodConfigurations/";
var authMethod = (id, type, state, extra = {}) => (c) => ({
  "@odata.type": `#microsoft.graph.${type}`,
  id,
  state: state(c),
  includeTargets: [{ targetType: "group", id: "all_users", isRegistrationRequired: false }],
  excludeTargets: [],
  ...extra
});
builders[AUTH + "Email"] = authMethod("Email", "emailAuthenticationMethodConfiguration", () => "enabled", { allowExternalIdLogin: true });
builders[AUTH + "FIDO2"] = authMethod("Fido2", "fido2AuthenticationMethodConfiguration", (c) => after(c, 0.5) ? "enabled" : "disabled", { isSelfServiceRegistrationAllowed: true, isAttestationEnforced: true, keyRestrictions: { isEnforced: false, enforcementType: "block", aaGuids: [] } });
builders[AUTH + "MicrosoftAuthenticator"] = authMethod("MicrosoftAuthenticator", "microsoftAuthenticatorAuthenticationMethodConfiguration", () => "enabled", { isSoftwareOathEnabled: false, featureSettings: { displayAppInformationRequiredState: { state: "enabled" }, displayLocationInformationRequiredState: { state: "enabled" }, numberMatchingRequiredState: { state: "enabled" } } });
builders[AUTH + "SMS"] = authMethod("Sms", "smsAuthenticationMethodConfiguration", (c) => after(c, 0.75) ? "disabled" : "enabled");
builders[AUTH + "TemporaryAccessPass"] = authMethod("TemporaryAccessPass", "temporaryAccessPassAuthenticationMethodConfiguration", () => "enabled", { defaultLifetimeInMinutes: 60, defaultLength: 8, minimumLifetimeInMinutes: 60, maximumLifetimeInMinutes: 480, isUsableOnce: true });
builders[AUTH + "SoftwareOath"] = authMethod("SoftwareOath", "softwareOathAuthenticationMethodConfiguration", () => "enabled");
builders[AUTH + "Voice"] = authMethod("Voice", "voiceAuthenticationMethodConfiguration", () => "disabled", { isOfficePhoneAllowed: false });
builders[AUTH + "X509Certificate"] = authMethod("X509Certificate", "x509CertificateAuthenticationMethodConfiguration", () => "disabled", { certificateUserBindings: [], authenticationModeConfiguration: { x509CertificateAuthenticationDefaultMode: "x509CertificateSingleFactor", rules: [] } });
function conditionalAccess(c) {
  const w = c.world;
  const bg = c.key("breakglass").guid();
  const mk = (n, name, state, created, modified, conditions, grant, session = null) => ({
    id: c.key("ca" + n).guid(),
    displayName: name,
    createdDateTime: iso4(addDays(w.latest, -created)),
    modifiedDateTime: modified ? iso4(addDays(w.latest, -modified)) : null,
    state,
    sessionControls: session,
    conditions: { applications: { includeApplications: ["All"], excludeApplications: [], includeUserActions: [], includeAuthenticationContextClassReferences: [] }, clientAppTypes: ["all"], signInRiskLevels: [], userRiskLevels: [], platforms: null, locations: null, devices: null, ...conditions },
    grantControls: grant
  });
  const allUsers = { users: { includeUsers: ["All"], excludeUsers: [], includeGroups: [], excludeGroups: [bg], includeRoles: [], excludeRoles: [], includeGuestsOrExternalUsers: null } };
  const list = [
    ...after(c, 0.3) ? [mk(1, "CA001-Block-Legacy-Authentication", "enabled", 21, 0, { ...allUsers, clientAppTypes: ["exchangeActiveSync", "other"] }, { operator: "OR", builtInControls: ["block"], customAuthenticationFactors: [], termsOfUse: [] })] : [],
    mk(2, "CA002-Require-MFA-All-Users", "enabled", 540, 95, allUsers, { operator: "OR", builtInControls: ["mfa"], customAuthenticationFactors: [], termsOfUse: [] }),
    mk(
      3,
      "CA003-Require-MFA-Admins",
      after(c, 0.4) ? "enabled" : "enabledForReportingButNotEnforced",
      300,
      after(c, 0.4) ? 12 : 60,
      { users: { includeUsers: [], excludeUsers: [], includeGroups: [], excludeGroups: [bg], includeRoles: Object.entries(ROLE_IDS).slice(0, 8).map(([, id]) => id), excludeRoles: [], includeGuestsOrExternalUsers: null } },
      { operator: "OR", builtInControls: ["mfa"], customAuthenticationFactors: [], termsOfUse: [] }
    ),
    mk(4, "CA004-Block-High-Risk-SignIns", "enabled", 410, 150, { ...allUsers, signInRiskLevels: ["high"] }, { operator: "OR", builtInControls: ["block"], customAuthenticationFactors: [], termsOfUse: [] }),
    mk(5, "CA005-Require-Compliant-Device-Office-Apps", "enabledForReportingButNotEnforced", 180, 40, { ...allUsers, applications: { includeApplications: ["Office365"], excludeApplications: [], includeUserActions: [], includeAuthenticationContextClassReferences: [] } }, { operator: "AND", builtInControls: ["mfa", "compliantDevice"], customAuthenticationFactors: [], termsOfUse: [] }),
    mk(6, "CA006-Block-Access-From-Untrusted-Countries", "enabled", 520, 200, { ...allUsers, locations: { includeLocations: ["All"], excludeLocations: [c.key("nl2").guid(), "AllTrusted"] } }, { operator: "OR", builtInControls: ["block"], customAuthenticationFactors: [], termsOfUse: [] }),
    mk(7, "CA007-Guests-Require-MFA", "enabled", 330, 0, { users: { includeUsers: ["GuestsOrExternalUsers"], excludeUsers: [], includeGroups: [], excludeGroups: [], includeRoles: [], excludeRoles: [], includeGuestsOrExternalUsers: { guestOrExternalUserTypes: "b2bCollaborationGuest,b2bCollaborationMember", externalTenants: { "@odata.type": "#microsoft.graph.conditionalAccessAllExternalTenants", membershipKind: "all" } } } }, { operator: "OR", builtInControls: ["mfa"], customAuthenticationFactors: [], termsOfUse: [] }),
    mk(8, "CA008-Require-ToU-For-Guests", "disabled", 260, 140, { users: { includeUsers: ["GuestsOrExternalUsers"], excludeUsers: [], includeGroups: [], excludeGroups: [], includeRoles: [], excludeRoles: [], includeGuestsOrExternalUsers: null } }, { operator: "OR", builtInControls: [], customAuthenticationFactors: [], termsOfUse: [c.key("tou").guid()] }),
    mk(9, "CA009-Admin-Portals-From-Trusted-Network", "enabled", 250, 75, { users: { includeUsers: [], excludeUsers: [], includeGroups: [], excludeGroups: [bg], includeRoles: [ROLE_IDS["Global Administrator"]], excludeRoles: [], includeGuestsOrExternalUsers: null }, applications: { includeApplications: ["797f4846-ba00-4fd7-ba43-dac1f8f63013"], excludeApplications: [], includeUserActions: [], includeAuthenticationContextClassReferences: [] }, locations: { includeLocations: ["All"], excludeLocations: ["AllTrusted"] } }, { operator: "OR", builtInControls: ["block"], customAuthenticationFactors: [], termsOfUse: [] }),
    mk(10, "CA010-Sign-In-Frequency-Unmanaged-Devices", "enabled", 205, 0, { ...allUsers, devices: { deviceFilter: { mode: "exclude", rule: "device.isCompliant -eq True" } } }, null, { signInFrequency: { value: 8, type: "hours", isEnabled: true, authenticationType: "primaryAndSecondaryAuthentication", frequencyInterval: "timeBased" }, persistentBrowser: { isEnabled: true, mode: "never" } }),
    ...after(c, 0.8) ? [mk(11, "CA011-Block-Device-Code-Flow", "enabled", 6, 0, { ...allUsers, authenticationFlows: { transferMethods: "deviceCodeFlow" } }, { operator: "OR", builtInControls: ["block"], customAuthenticationFactors: [], termsOfUse: [] })] : []
  ];
  return list;
}
function groups(c) {
  const w = c.world;
  const sec = ["sg-azure-platform-owners", "sg-azure-prod-contributors", "sg-azure-nonprod-contributors", "sg-webshop-deployers", "sg-breakglass-excluded", "sg-mfa-exempt-service-accounts", "sg-finance-reporting", "sg-copilot-pilot", "sg-avd-support-users", "sg-privileged-access-reviewers"];
  const eng = w.members.filter((p) => p.enabled && p.department === "Engineering");
  const base = (id, name, extra, owners, members) => ({
    id,
    deletedDateTime: null,
    classification: null,
    createdDateTime: iso4(addDays(w.latest, -c.key("gc" + name).int(60, 1200))),
    description: null,
    displayName: name,
    expirationDateTime: null,
    groupTypes: [],
    isAssignableToRole: false,
    mail: null,
    mailEnabled: false,
    mailNickname: name.toLowerCase().replace(/[^a-z0-9]/g, ""),
    membershipRule: null,
    membershipRuleProcessingState: null,
    securityEnabled: true,
    visibility: null,
    ...extra,
    Owners: owners.map(ref),
    Members: members.map(ref)
  });
  const out = sec.map((n, i) => {
    let members = c.key("gm" + n).sample(w.members.filter((p) => p.enabled), n.includes("breakglass") ? 2 : n.includes("copilot") ? 15 : c.key("gml" + n).int(3, 14));
    if (n === "sg-azure-prod-contributors" && after(c, 0.5)) members = members.slice(1);
    return base(c.key("g" + n).guid(), n, { isAssignableToRole: n.includes("privileged") || n.includes("platform") }, w.admins.slice(0, 2), members);
  });
  c.dir.groups.forEach((g) => out.push(base(g.id, g.name, { mailEnabled: true, securityEnabled: false, groupTypes: g.types ? ["Unified"] : [], mail: g.mail, visibility: "Private", mailNickname: g.mail.split("@")[0] }, g.owners, c.key("gmem" + g.id).sample(w.members.filter((p) => p.enabled), Math.min(g.members, 10)))));
  out.push(base(c.key("dyn").guid(), "dyn-all-engineers", { groupTypes: ["DynamicMembership"], membershipRule: '(user.department -eq "Engineering") and (user.accountEnabled -eq true)', membershipRuleProcessingState: "On" }, [], []));
  void eng;
  return out;
}
function applications(c) {
  const own = (a) => a.owners.map((u) => c.world.members.find((p) => p.upn === u)).filter(Boolean).map((p) => ref(p));
  return c.dir.apps.filter((a) => a.createdOn.getTime() <= c.runDate.getTime()).map((a) => ({
    id: a.id,
    deletedDateTime: null,
    appId: a.appId,
    applicationTemplateId: null,
    createdDateTime: iso4(a.createdOn),
    description: null,
    displayName: a.displayName,
    groupMembershipClaims: null,
    identifierUris: a.idUri ? [a.idUri] : [],
    isFallbackPublicClient: false,
    signInAudience: a.audience,
    publisherDomain: c.world.domain,
    requiredResourceAccess: a.appPerms.length ? [{ resourceAppId: "00000003-0000-0000-c000-000000000000", resourceAccess: a.appPerms.map((p) => ({ id: c.key("perm" + p).guid(), type: "Role" })) }] : [],
    web: { homePageUrl: null, redirectUris: a.idUri ? [] : [`https://${a.displayName}.${c.world.tenantName.toLowerCase()}-demo.example/signin-oidc`], implicitGrantSettings: { enableAccessTokenIssuance: false, enableIdTokenIssuance: false } },
    // Credential metadata only: Graph never returns a secret's value after creation
    passwordCredentials: a.secrets.map((s) => ({ customKeyIdentifier: null, displayName: s.name, endDateTime: iso4(rotated(c, a, s.end)), hint: c.key("hint" + a.id + s.name).hex(3), keyId: c.key("kid" + a.id + s.name).guid(), secretText: null, startDateTime: iso4(s.start) })),
    keyCredentials: a.certs.map((k) => ({ customKeyIdentifier: c.key("cki" + a.id).hex(40).toUpperCase(), displayName: k.name, endDateTime: iso4(k.end), key: null, keyId: c.key("kcid" + a.id).guid(), startDateTime: iso4(k.start), type: "AsymmetricX509Cert", usage: "Verify" })),
    ExtensionProperties: [],
    Owners: own(a),
    TokenIssuancePolicies: [],
    TokenLifetimePolicies: [],
    AppManagementPolicies: []
  }));
}
var rotated = (c, a, end) => a.displayName === "azpilot-crm-connector" && after(c, 0.55) ? addDays(c.world.latest, 380) : end;
function servicePrincipals(c) {
  const w = c.world;
  const ms = [
    ["Microsoft Graph", "00000003-0000-0000-c000-000000000000", "graph.microsoft.com"],
    ["Office 365 Exchange Online", "00000002-0000-0ff1-ce00-000000000000", "outlook.office365.com"],
    ["Office 365 SharePoint Online", "00000003-0000-0ff1-ce00-000000000000", "sharepoint.com"],
    ["Microsoft Teams", "cc15fd57-2c6c-4117-a88c-83b1d56b4bbe", "teams.microsoft.com"],
    ["Azure Portal", "c44b4083-3bb0-49c1-b47d-974e53cbdf3c", "portal.azure.com"],
    ["Windows Azure Active Directory", "00000002-0000-0000-c000-000000000000", "graph.windows.net"],
    ["Azure Resource Manager", "797f4846-ba00-4fd7-ba43-dac1f8f63013", "management.azure.com"],
    ["Microsoft Intune", "0000000a-0000-0000-c000-000000000000", "intune.microsoft.com"],
    ["Azure Virtual Desktop", "9cdead84-a844-4324-93f2-b2e6bb768d07", "wvd.microsoft.com"],
    ["Microsoft Office 365 Portal", "00000006-0000-0ff1-ce00-000000000000", "portal.office.com"],
    ["Power BI Service", "00000009-0000-0000-c000-000000000000", "analysis.windows.net"],
    ["Microsoft Defender for Cloud", "8ba0c6a7-8a4f-4f69-9b8a-1f6d2d9a1b0e", "security.microsoft.com"]
  ];
  const sp = (id, appId, name, type, tags, children = {}) => ({
    id,
    deletedDateTime: null,
    accountEnabled: true,
    appId,
    appDisplayName: name,
    appDescription: null,
    appOwnerOrganizationId: type === "Application" && name.startsWith("azpilot") ? w.tenantId : "f8cdef31-a31e-4b4a-93e4-5f571e91255a",
    appRoleAssignmentRequired: false,
    displayName: name,
    servicePrincipalNames: [appId],
    servicePrincipalType: type,
    signInAudience: "AzureADMultipleOrgs",
    tags,
    replyUrls: [],
    loginUrl: null,
    logoutUrl: null,
    notificationEmailAddresses: [],
    preferredSingleSignOnMode: null,
    AppRoleAssignments: [],
    AppRoleAssignedTo: [],
    Oauth2PermissionGrants: [],
    DelegatedPermissionClassifications: [],
    Owners: [],
    ClaimsMappingPolicies: [],
    HomeRealmDiscoveryPolicies: [],
    TokenIssuancePolicies: [],
    TokenLifetimePolicies: [],
    AppManagementPolicies: [],
    ...children
  });
  const out = [];
  ms.forEach(([name, appId], i) => out.push(sp(c.key("msp" + name).guid(), appId, name, "Application", [], i === 0 ? { AppRoleAssignedTo: c.dir.apps.filter((a) => a.appPerms.length).map((a) => ({ id: c.key("ara" + a.id).hex(24), principalDisplayName: a.displayName, principalId: a.spId, principalType: "ServicePrincipal", resourceDisplayName: "Microsoft Graph", appRoleId: c.key("perm" + a.appPerms[0]).guid() })) } : i === 3 || i === 9 ? { DelegatedPermissionClassifications: { _error: "Resource does not exist or one of its queried reference-property objects are not present." } } : {})));
  c.dir.apps.filter((a) => a.createdOn.getTime() <= c.runDate.getTime()).forEach((a) => out.push(sp(a.spId, a.appId, a.displayName, "Application", ["WindowsAzureActiveDirectoryIntegratedApp"], {
    AppRoleAssignments: a.appPerms.map((p) => ({ id: c.key("aa" + a.id + p).hex(24), appRoleId: c.key("perm" + p).guid(), principalDisplayName: a.displayName, principalId: a.spId, principalType: "ServicePrincipal", resourceDisplayName: "Microsoft Graph", resourceId: out[0].id })),
    Owners: a.owners.map((u) => w.members.find((p) => p.upn === u)).filter(Boolean).map((p) => ref(p))
  })));
  c.dir.entApps.forEach((a) => out.push({ ...sp(a.id, a.appId, a.name, "Application", ["WindowsAzureActiveDirectoryIntegratedApp"], { Owners: a.owners.map((u) => w.members.find((p) => p.upn === u)).filter(Boolean).map((p) => ref(p)) }), appRoleAssignmentRequired: a.assignmentRequired, loginUrl: a.ssoUrl, preferredSingleSignOnMode: a.sso === "none" ? null : a.sso === "password" ? "password" : a.sso, notificationEmailAddresses: [`it-alerts@${w.domain}`], appOwnerOrganizationId: c.key("org" + a.name).guid() }));
  VM_MI.forEach((n) => out.push(sp(c.key("mi" + n).guid(), c.key("miapp" + n).guid(), n, "ManagedIdentity", ["WindowsAzureActiveDirectoryIntegratedApp"])));
  return out;
}
var VM_MI = ["vm-erp-app-01", "vm-crm-web-01", "func-int-orders-prod-weu-01", "app-webshop-api-prod-weu-01", "logic-orders-to-erp-prod", "aa-azpilot-ops-weu-01"];
function directoryAssignments(c) {
  const list = c.dir.privileged.filter((p) => p.type === "Active (Permanent)").map((p) => ({ person: p.person, roleId: p.roleId }));
  if (after(c, 0.6)) list.push({ person: c.world.members.filter((p) => p.enabled && p.department === "Engineering")[3], roleId: ROLE_IDS["Security Administrator"] });
  return list.map((x) => ({
    id: c.key("rasg" + x.person.id + x.roleId).hex(32).replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, "$1-$2-$3-$4-$5"),
    principalId: x.person.id,
    roleDefinitionId: x.roleId,
    directoryScopeId: "/",
    appScopeId: null,
    principal: { "@odata.type": "#microsoft.graph.user", id: x.person.id, displayName: x.person.displayName, userPrincipalName: x.person.upn, accountEnabled: x.person.enabled }
  }));
}
function entraSnapshots(world, dir, schema, weeks) {
  const selected = schema.filter((e) => !e.heavy);
  return Array.from({ length: weeks }, (_, week) => week).map((week) => {
    const runDate = world.runDates[week];
    const c = { world, dir, w: week, weeks, runDate, key: (k) => rngFor(world.seed, "entra", k) };
    const entries = selected.map((s) => {
      if (UNAVAILABLE[s.path]) return { path: s.path, area: s.area, status: "error", error: UNAVAILABLE[s.path], data: null };
      const b = builders[s.path];
      return { path: s.path, area: s.area, status: "ok", error: null, data: b ? b(c) : [] };
    });
    return { takenAt: new Date(runDate.getTime() + 6 * 36e5 + rngFor("entra-ts", week).int(300, 900) * 1e3), week, entries };
  });
}

// scripts/seed-demo-tenant.ts
function parseArgs(argv) {
  const a = { name: "AzPilot", weeks: 8, seed: "azpilot-demo-v1", activate: true, force: false, exportDir: null, dryRun: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    const next = () => {
      const v = argv[++i];
      if (v === void 0) throw new Error(`${k} needs a value`);
      return v;
    };
    if (k === "--name") a.name = next();
    else if (k === "--weeks") a.weeks = Math.max(2, Math.min(26, Number(next()) || 8));
    else if (k === "--seed") a.seed = next();
    else if (k === "--export") a.exportDir = next();
    else if (k === "--no-activate") a.activate = false;
    else if (k === "--force") a.force = true;
    else if (k === "--dry-run") a.dryRun = true;
    else if (k === "-h" || k === "--help") a.help = true;
    else throw new Error(`Unknown option ${k}`);
  }
  return a;
}
var HELP = `Seed a fictional tenant into AzBioma.

  --name <text>      Tenant name (default AzPilot)
  --weeks <n>        Weekly runs of history, 2-26 (default 8)
  --seed <text>      Different seed = a different but equally consistent tenant
  --export <dir>     Also write the latest data as JSON files (for fixtures / MCP work)
  --no-activate      Do not make the tenant the active one
  --force            Overwrite an existing tenant of that name even if it looks real
  --dry-run          Generate and report, but write nothing (use with --export to only export)
`;
var SERVER_DIR = import_path.default.resolve(__dirname, "..");
var ROOT = import_path.default.resolve(SERVER_DIR, "..");
var DATA_DIR = process.env.AZBIOMA_DATA_DIR ? import_path.default.resolve(process.env.AZBIOMA_DATA_DIR) : import_path.default.join(SERVER_DIR, "data");
function loadApp(name, optional = false) {
  const candidates = [import_path.default.join(SERVER_DIR, "dist", "services", `${name}.js`), import_path.default.join(SERVER_DIR, "src", "services", `${name}.ts`)];
  const found = candidates.find((c) => import_fs.default.existsSync(c) && (c.endsWith(".js") || !!require.extensions?.[".ts"]));
  if (!found) {
    if (optional) return null;
    throw new Error(`Cannot find the AzBioma module "${name}". Looked in:
    ${candidates.join("\n    ")}
  Run this from AzBioma's server folder, e.g. "cd <install>\\server" then "node scripts\\seed-demo-tenant.standalone.js".`);
  }
  return require(found);
}
function listFiles(dir, ext) {
  return import_fs.default.existsSync(dir) ? import_fs.default.readdirSync(dir).filter((f) => f.toLowerCase().endsWith(ext)).sort() : [];
}
function listCategorised(dir, ext) {
  const map = /* @__PURE__ */ new Map();
  if (!import_fs.default.existsSync(dir)) return map;
  for (const cat of import_fs.default.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory())) {
    for (const f of listFiles(import_path.default.join(dir, cat.name), ext)) map.set(f, cat.name);
  }
  return map;
}
var INACTIVE_STATUSES = /* @__PURE__ */ new Set([
  "INACTIVE",
  "DISABLED",
  "STOPPED",
  "DEALLOCATED",
  "EMPTY",
  "IDLE",
  "ORPHANED",
  "STALE",
  "UNASSIGNED",
  "OVERSIZED",
  "OVER-PROVISIONED",
  "OVER-REDUNDANT",
  "SCHEDULE CANDIDATE"
]);
var countInactive = (rows) => rows.filter((r) => INACTIVE_STATUSES.has(String(r?.Status ?? r?.status ?? "").toUpperCase())).length;
var SCHEMA = `
  CREATE TABLE IF NOT EXISTS assessment_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT, script_name TEXT NOT NULL, script_type TEXT NOT NULL DEFAULT 'az', category TEXT NOT NULL,
    run_date TEXT NOT NULL, run_timestamp TEXT NOT NULL, record_count INTEGER NOT NULL DEFAULT 0, inactive_count INTEGER NOT NULL DEFAULT 0,
    result_json TEXT NOT NULL, UNIQUE (script_name, run_date)
  );
  CREATE INDEX IF NOT EXISTS idx_runs_date ON assessment_runs (run_date);
  CREATE INDEX IF NOT EXISTS idx_runs_script ON assessment_runs (script_name);
  CREATE INDEX IF NOT EXISTS idx_runs_type ON assessment_runs (script_type);
  CREATE INDEX IF NOT EXISTS idx_runs_category ON assessment_runs (category);
  CREATE TABLE IF NOT EXISTS autorun_log (id INTEGER PRIMARY KEY AUTOINCREMENT, run_timestamp TEXT NOT NULL, status TEXT NOT NULL, details TEXT);
  CREATE TABLE IF NOT EXISTS entra_snapshots (
    id INTEGER PRIMARY KEY AUTOINCREMENT, taken_at TEXT NOT NULL, source TEXT NOT NULL, label TEXT,
    entry_count INTEGER NOT NULL DEFAULT 0, error_count INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS entra_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT, snapshot_id INTEGER NOT NULL REFERENCES entra_snapshots (id) ON DELETE CASCADE,
    path TEXT NOT NULL, area TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'ok', error TEXT, record_count INTEGER NOT NULL DEFAULT 0,
    data_json TEXT, UNIQUE (snapshot_id, path)
  );
  CREATE INDEX IF NOT EXISTS idx_entra_snapshots_taken ON entra_snapshots (taken_at);
  CREATE TABLE IF NOT EXISTS entra_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;
function safeName(p) {
  return p.replace(/[^A-Za-z0-9._/-]/g, "_");
}
function writeJson(file, data2) {
  import_fs.default.mkdirSync(import_path.default.dirname(file), { recursive: true });
  import_fs.default.writeFileSync(file, JSON.stringify(data2, null, 2), "utf8");
}
function exportDataset(dir, world, weekly, snapshots) {
  const latest = weekly[weekly.length - 1];
  const manifest = [];
  for (const r of latest) {
    const rel = `reports/${r.type}/${safeName(r.name.replace(/\.(kql|ps1)$/i, ""))}.json`;
    writeJson(import_path.default.join(dir, rel), r.rows);
    manifest.push({ type: r.type, name: r.name, category: r.category, file: rel, rows: r.rows.length, inactive: countInactive(r.rows), columns: r.rows[0] ? Object.keys(r.rows[0]) : [] });
  }
  const history = weekly[0].map((_, i) => i).length && Object.fromEntries(latest.map((r) => [
    `${r.type}:${r.name}`,
    weekly.map((runs, w) => ({ runDate: isoDate(world.runDates[w]), rows: runs.find((x) => x.type === r.type && x.name === r.name)?.rows.length ?? 0 }))
  ]));
  writeJson(import_path.default.join(dir, "history.json"), history);
  writeJson(import_path.default.join(dir, "manifest.json"), manifest);
  writeJson(import_path.default.join(dir, "tenant.json"), {
    name: world.tenantName,
    tenantId: world.tenantId,
    domain: world.domain,
    generated: "synthetic \u2014 no real tenant, person or credential",
    subscriptions: world.subs.map((s) => ({ id: s.id, name: s.name })),
    resourceGroups: world.rgs.length,
    members: world.members.length,
    guests: world.guests.length,
    runDates: world.runDates.map(isoDate)
  });
  let entraFiles = 0;
  const snap = snapshots[snapshots.length - 1];
  if (snap) {
    for (const e of snap.entries) if (e.status === "ok") {
      writeJson(import_path.default.join(dir, "entra", safeName(e.path) + ".json"), e.data);
      entraFiles++;
    }
  }
  console.log(`
Exported ${manifest.length} reports${entraFiles ? ` and ${entraFiles} Entra source files` : ""} to ${import_path.default.relative(process.cwd(), dir) || "."}`);
}
function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(HELP);
    return;
  }
  const now = /* @__PURE__ */ new Date();
  const world = buildWorld({ weeks: args.weeks, now, seed: args.seed, tenantName: args.name });
  const ctx = { world, weeks: args.weeks };
  const dir = buildDirectory(world);
  if (!import_fs.default.existsSync(import_path.default.join(ROOT, "KQLScripts")) && !import_fs.default.existsSync(import_path.default.join(ROOT, "AzScripts"))) {
    throw new Error(`Cannot find the KQLScripts / AzScripts folders next to the server folder (looked in ${ROOT}). Run this from <install>\\server.`);
  }
  const kqlCats = listCategorised(import_path.default.join(ROOT, "KQLScripts"), ".kql");
  const azFiles = listFiles(import_path.default.join(ROOT, "AzScripts"), ".ps1").filter((f) => /^Az-Report/i.test(f));
  const m365Cats = listCategorised(import_path.default.join(ROOT, "M365Scripts"), ".ps1");
  const govCats = listCategorised(import_path.default.join(ROOT, "AzGovScripts"), ".kql");
  const warnings = [];
  const weekly = world.runDates.map((_, w) => {
    const runs = [];
    const az = azureRun(ctx, w);
    for (const [name, rows] of Object.entries(az.kql)) {
      const cat = kqlCats.get(name);
      if (!cat) {
        if (w === 0) warnings.push(`KQL query ${name} is not in KQLScripts/ \u2014 skipped`);
        continue;
      }
      runs.push({ type: "kql", name, category: cat, rows });
    }
    for (const [name, rows] of Object.entries(az.az)) {
      if (!azFiles.includes(name)) {
        if (w === 0) warnings.push(`Az script ${name} is not in AzScripts/ \u2014 skipped`);
        continue;
      }
      runs.push({ type: "az", name, category: "az", rows });
    }
    for (const [name, rows] of Object.entries(m365Run(world, dir, w))) {
      const cat = m365Cats.get(name);
      if (!cat) {
        if (w === 0) warnings.push(`M365 script ${name} is not in M365Scripts/ \u2014 skipped`);
        continue;
      }
      runs.push({ type: "m365", name, category: cat, rows });
    }
    for (const [name, rows] of Object.entries(azGovRun(world, dir, w))) {
      const cat = govCats.get(name);
      if (!cat) {
        if (w === 0) warnings.push(`Az Governance report ${name} is not in AzGovScripts/ \u2014 skipped`);
        continue;
      }
      runs.push({ type: "azgov", name, category: cat, rows });
    }
    runs.push({ type: "governance", name: "Governance-ResourceGroups", category: "governance", rows: rgGovernanceRun(world, dir, w) });
    return runs;
  });
  const have = new Set(weekly[weekly.length - 1].map((r) => `${r.type}:${r.name}`));
  for (const [file] of kqlCats) if (!have.has(`kql:${file}`)) warnings.push(`KQL query ${file} produced no rows in the latest run (ok if nothing is wasted there)`);
  for (const f of azFiles) if (!have.has(`az:${f}`)) warnings.push(`Az script ${f} has no demo generator`);
  for (const [f] of m365Cats) if (!have.has(`m365:${f}`)) warnings.push(`M365 script ${f} has no demo generator`);
  for (const [f] of govCats) if (!have.has(`azgov:${f}`)) warnings.push(`Az Governance report ${f} has no demo generator`);
  let snapshots = [];
  try {
    const schemaModule = loadApp("entraSchema", true);
    if (!schemaModule) throw new Error("missing");
    snapshots = entraSnapshots(world, dir, schemaModule.ENTRA_SCHEMA, args.weeks);
  } catch {
    warnings.push("This install has no Entra Spector, so Entra snapshots are skipped (everything else is seeded)");
  }
  const latest = weekly[weekly.length - 1];
  console.log(`
Tenant "${world.tenantName}"  ${world.tenantId}  ${world.domain}`);
  console.log(`Subscriptions: ${world.subs.map((s) => s.name).join(", ")}   Resource groups: ${world.rgs.length}   People: ${world.members.length} members + ${world.guests.length} guests`);
  console.log(`History: ${world.runDates.length} weekly runs, ${isoDate(world.runDates[0])} \u2192 ${isoDate(world.latest)}`);
  const byType = /* @__PURE__ */ new Map();
  for (const r of latest) {
    const e = byType.get(r.type) ?? { reports: 0, rows: 0 };
    e.reports++;
    e.rows += r.rows.length;
    byType.set(r.type, e);
  }
  for (const [t, e] of byType) console.log(`  ${t.padEnd(10)} ${String(e.reports).padStart(3)} reports  ${String(e.rows).padStart(5)} rows (latest run)`);
  if (snapshots.length) {
    const last = snapshots[snapshots.length - 1];
    console.log(`  entra      ${String(snapshots.length).padStart(3)} snapshots  ${last.entries.filter((e) => e.status === "ok").length} sources ok, ${last.entries.filter((e) => e.status === "error").length} unavailable (latest)`);
  }
  for (const w of warnings) console.log(`  ! ${w}`);
  if (args.exportDir) exportDataset(import_path.default.resolve(args.exportDir), world, weekly, snapshots);
  if (args.dryRun) {
    console.log("\nDry run: nothing written to the database.");
    return;
  }
  const store = loadApp("settingsStore");
  const { createTenant, getAllTenants, setActiveTenant, getSettings, saveSettings, getAutorunSettings, saveAutorunSettings } = store;
  if (typeof createTenant !== "function") {
    throw new Error("This AzBioma build has no multi-tenant support (no tenant switcher in the top bar), so a second tenant cannot be registered. Use a newer build, or seed an empty install and accept that the data lands in the single default tenant.");
  }
  const { runWithTenant } = loadApp("tenantContext");
  let profile = getAllTenants().find((t) => t.name.toLowerCase() === args.name.toLowerCase());
  if (profile) {
    const looksReal = !!(profile.settings.clientId || profile.settings.clientSecret || profile.settings.certificatePath);
    const dbPath = import_path.default.join(DATA_DIR, profile.dbFile);
    const hasData = import_fs.default.existsSync(dbPath) && import_fs.default.statSync(dbPath).size > 1e5;
    if ((looksReal || hasData) && !args.force) {
      throw new Error(`A tenant named "${args.name}" already exists and ${looksReal ? "has credentials configured" : "already holds data"}. Pick another name with --name, or re-run with --force to overwrite its data.`);
    }
  } else {
    profile = createTenant(args.name);
  }
  runWithTenant(profile.key, () => {
    saveSettings({ ...getSettings(), tenantId: world.tenantId, exchangeOrganization: world.domain });
    saveAutorunSettings({
      ...getAutorunSettings(),
      enabled: false,
      schedule: "0 6 * * 1",
      runKql: true,
      runM365: true,
      runAz: true,
      runAzGov: true,
      runEntra: true
    });
  });
  if (args.activate) setActiveTenant(profile.key);
  import_fs.default.mkdirSync(DATA_DIR, { recursive: true });
  const dbFile = import_path.default.join(DATA_DIR, profile.dbFile);
  const db = new import_better_sqlite3.default(dbFile);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(SCHEMA);
  db.pragma("user_version = 1");
  db.exec("DELETE FROM assessment_runs; DELETE FROM autorun_log; DELETE FROM entra_entries; DELETE FROM entra_snapshots; DELETE FROM entra_settings;");
  const insertRun = db.prepare(`INSERT OR REPLACE INTO assessment_runs
    (script_name, script_type, category, run_date, run_timestamp, record_count, inactive_count, result_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
  const log = db.prepare("INSERT INTO autorun_log (run_timestamp, status, details) VALUES (?, ?, ?)");
  const insertSnapshot = db.prepare("INSERT INTO entra_snapshots (taken_at, source, label, entry_count, error_count) VALUES (?, ?, ?, ?, ?)");
  const insertEntry = db.prepare("INSERT INTO entra_entries (snapshot_id, path, area, status, error, record_count, data_json) VALUES (?, ?, ?, ?, ?, ?, ?)");
  const stamp = new Rng(`${args.seed}|timestamps`);
  db.transaction(() => {
    weekly.forEach((runs, w) => {
      const day = isoDate(world.runDates[w]);
      let t = world.runDates[w].getTime() + 6 * 36e5 + stamp.int(0, 40) * 1e3;
      log.run(new Date(t).toISOString(), "started", "schedule: 0 6 * * 1");
      let findings = 0;
      for (const r of runs) {
        t += (r.type === "kql" ? stamp.int(4, 22) : r.type === "m365" ? stamp.int(18, 150) : r.type === "az" ? stamp.int(30, 260) : stamp.int(4, 18)) * 1e3;
        insertRun.run(r.name, r.type, r.category, day, new Date(t).toISOString(), r.rows.length, countInactive(r.rows), JSON.stringify(r.rows));
        if (r.type !== "governance") findings += r.rows.length;
      }
      let entraNote = "";
      const snap = snapshots.find((sn) => sn.week === w);
      if (snap) {
        t += stamp.int(25, 70) * 1e3;
        const failed = snap.entries.filter((e) => e.status === "error").length;
        const snapshotId = Number(insertSnapshot.run(new Date(t).toISOString(), "graph", null, snap.entries.length, failed).lastInsertRowid);
        for (const e of snap.entries) {
          const count = Array.isArray(e.data) ? e.data.length : e.data ? 1 : 0;
          insertEntry.run(snapshotId, e.path, e.area, e.status, e.error, count, e.data === null ? null : JSON.stringify(e.data));
        }
        entraNote = `; Entra Spector snapshot of ${snap.entries.length - failed} source(s)${failed ? `, ${failed} unavailable` : ""}`;
      }
      t += stamp.int(2, 9) * 1e3;
      const hiccup = w === Math.min(2, weekly.length - 2);
      log.run(new Date(t).toISOString(), hiccup ? "completed_with_errors" : "completed", `${findings} findings across all assessments, ${hiccup ? 1 : 0} error(s)${entraNote}`);
    });
  })();
  const total = db.prepare("SELECT COUNT(*) AS n, SUM(record_count) AS rows FROM assessment_runs").get();
  db.close();
  console.log(`
Wrote ${total.n} report runs (${total.rows} rows) and ${snapshots.length} Entra snapshot(s) to ${import_path.default.relative(process.cwd(), dbFile)}`);
  console.log(`Tenant "${profile.name}" ${args.activate ? "is now the active tenant" : "registered (not activated)"}. Start AzBioma and pick it in the tenant switcher.`);
}
try {
  main();
} catch (err) {
  console.error(`
Seed failed: ${err.message}`);
  process.exit(1);
}
