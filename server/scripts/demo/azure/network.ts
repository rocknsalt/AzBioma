// Networking: NSGs, NICs, public IPs, VPN gateways and the unused-network-resource KQL queries.

import { rngFor } from '../rng';
import { Ctx, Domain, empty, azRow, argTags, details, armId, rgNamed, tagsOf, findingLife, present, stable, round, Life } from './common';
import { VMS, vmProfileAt } from './compute';

const lifeFor = (ctx: Ctx, key: string, resolved = 0.25, added = 0.15): Life => findingLife(rngFor('life', key), ctx.weeks, resolved, added);

// ── NSGs ─────────────────────────────────────────────────────────────────────
interface NsgDef { name: string; rg: string; subnets: string[]; nics: number; inbound: number; outbound: number; flow: string | null; orphan?: boolean; exposed?: Array<{ rule: string; priority: number; port: string; src: string }> }
const NSGS: NsgDef[] = [
  { name: 'nsg-hub-snet-mgmt-weu', rg: 'rg-hub-network-prod-weu-001', subnets: ['snet-mgmt'], nics: 3, inbound: 4, outbound: 1, flow: 'stmonlogsprodweu001' },
  { name: 'nsg-hub-snet-jump-weu', rg: 'rg-hub-network-prod-weu-001', subnets: ['snet-jump'], nics: 1, inbound: 3, outbound: 0, flow: 'stmonlogsprodweu001', exposed: [{ rule: 'Allow-RDP-Any', priority: 310, port: '3389', src: '*' }] },
  { name: 'nsg-erp-snet-app-weu', rg: 'rg-erp-prod-weu-001', subnets: ['snet-erp-app'], nics: 3, inbound: 5, outbound: 2, flow: 'stmonlogsprodweu001' },
  { name: 'nsg-erp-snet-db-weu', rg: 'rg-erp-prod-weu-001', subnets: ['snet-erp-db'], nics: 1, inbound: 3, outbound: 1, flow: 'stmonlogsprodweu001' },
  { name: 'nsg-erp-test-snet-app-weu', rg: 'rg-erp-test-weu-001', subnets: ['snet-erp-test'], nics: 2, inbound: 3, outbound: 0, flow: null },
  { name: 'nsg-erp-dev-vm-weu', rg: 'rg-erp-dev-weu-001', subnets: [], nics: 1, inbound: 2, outbound: 0, flow: null, exposed: [{ rule: 'SSH-from-internet', priority: 1000, port: '22', src: 'Internet' }] },
  { name: 'nsg-crm-snet-web-weu', rg: 'rg-crm-prod-weu-001', subnets: ['snet-crm-web'], nics: 2, inbound: 4, outbound: 0, flow: 'stmonlogsprodweu001' },
  { name: 'nsg-crm-snet-db-weu', rg: 'rg-crm-prod-weu-001', subnets: ['snet-crm-db'], nics: 1, inbound: 2, outbound: 1, flow: 'stmonlogsprodweu001' },
  { name: 'nsg-crm-dev-vm-weu', rg: 'rg-crm-dev-weu-001', subnets: [], nics: 1, inbound: 1, outbound: 0, flow: null },
  { name: 'nsg-dp-snet-compute-weu', rg: 'rg-data-platform-prod-weu-001', subnets: ['snet-dp-compute'], nics: 2, inbound: 3, outbound: 1, flow: 'stmonlogsprodweu001' },
  { name: 'nsg-avd-snet-hosts-weu', rg: 'rg-avd-prod-weu-001', subnets: ['snet-avd-hosts'], nics: 6, inbound: 2, outbound: 2, flow: 'stmonlogsprodweu001' },
  { name: 'nsg-devops-snet-agents-weu', rg: 'rg-devops-shared-weu-001', subnets: ['snet-agents'], nics: 3, inbound: 1, outbound: 0, flow: null },
  { name: 'nsg-agw-webshop-weu', rg: 'rg-webshop-prod-weu-001', subnets: ['snet-agw'], nics: 0, inbound: 4, outbound: 0, flow: 'stmonlogsprodweu001' },
  { name: 'nsg-pe-snet-weu', rg: 'rg-hub-network-prod-weu-001', subnets: ['snet-private-endpoints'], nics: 0, inbound: 0, outbound: 0, flow: null },
  { name: 'nsg-mon-snet-weu', rg: 'rg-monitoring-prod-weu-001', subnets: ['snet-mon'], nics: 1, inbound: 2, outbound: 0, flow: null },
  // Orphaned: attached to nothing
  { name: 'nsg-old-web-weu', rg: 'rg-webshop-prod-weu-001', subnets: [], nics: 0, inbound: 3, outbound: 0, flow: null, orphan: true },
  { name: 'nsg-poc-iot-neu-01', rg: 'rg-poc-iot-neu-001', subnets: [], nics: 0, inbound: 2, outbound: 1, flow: null, orphan: true },
  { name: 'nsg-migration-test', rg: 'rg-temp-migration-test', subnets: [], nics: 0, inbound: 1, outbound: 0, flow: null, orphan: true, exposed: [{ rule: 'Allow-All-Inbound', priority: 100, port: '*', src: '*' }] },
  { name: 'nsg-sandbox-old', rg: 'rg-test-1', subnets: [], nics: 0, inbound: 0, outbound: 0, flow: null, orphan: true },
];

// ── Public IPs ───────────────────────────────────────────────────────────────
interface PipDef { name: string; rg: string; sku: 'Standard' | 'Basic'; alloc: 'Static' | 'Dynamic'; to: string; traffic: 'high' | 'low' | 'none' }
const PIPS: PipDef[] = [
  { name: 'pip-agw-webshop-prod-weu-01', rg: 'rg-webshop-prod-weu-001', sku: 'Standard', alloc: 'Static', to: 'Application Gateway: agw-webshop-prod-weu-01', traffic: 'high' },
  { name: 'pip-vpng-hub-prod-weu-01', rg: 'rg-hub-network-prod-weu-001', sku: 'Standard', alloc: 'Static', to: 'VPN Gateway: vpng-hub-prod-weu-01', traffic: 'high' },
  { name: 'pip-vpng-legacy-site-neu-01', rg: 'rg-hub-network-prod-neu-001', sku: 'Standard', alloc: 'Static', to: 'VPN Gateway: vpng-legacy-site-neu-01', traffic: 'none' },
  { name: 'pip-lb-crm-prod-weu-01', rg: 'rg-crm-prod-weu-001', sku: 'Standard', alloc: 'Static', to: 'Load Balancer: lb-crm-prod-weu-01', traffic: 'high' },
  { name: 'pip-hub-jump-weu-01', rg: 'rg-hub-network-prod-weu-001', sku: 'Standard', alloc: 'Static', to: 'NIC: nic-vm-hub-jump-01-01', traffic: 'low' },
  { name: 'pip-erp-dev-vm-weu-01', rg: 'rg-erp-dev-weu-001', sku: 'Basic', alloc: 'Dynamic', to: 'NIC: nic-vm-erp-dev-01-01', traffic: 'none' },
  { name: 'pip-fw-hub-prod-weu-01', rg: 'rg-hub-network-prod-weu-001', sku: 'Standard', alloc: 'Static', to: 'Azure Firewall: afw-hub-prod-weu-01', traffic: 'high' },
  { name: 'pip-natgw-integration-weu-01', rg: 'rg-integration-prod-weu-001', sku: 'Standard', alloc: 'Static', to: 'NAT Gateway: natgw-integration-weu-01', traffic: 'high' },
  // Not attached to anything
  { name: 'pip-old-web-weu-01', rg: 'rg-webshop-prod-weu-001', sku: 'Standard', alloc: 'Static', to: 'UNASSIGNED', traffic: 'none' },
  { name: 'pip-poc-iot-neu-01', rg: 'rg-poc-iot-neu-001', sku: 'Standard', alloc: 'Static', to: 'UNASSIGNED', traffic: 'none' },
  { name: 'pip-migration-test-01', rg: 'rg-temp-migration-test', sku: 'Basic', alloc: 'Dynamic', to: 'UNASSIGNED', traffic: 'none' },
  { name: 'pip-sandbox-test-01', rg: 'rg-test-1', sku: 'Basic', alloc: 'Dynamic', to: 'UNASSIGNED', traffic: 'none' },
  { name: 'pip-hackathon-gpu-01', rg: 'rg-hackathon-q3-weu-001', sku: 'Standard', alloc: 'Static', to: 'UNASSIGNED', traffic: 'none' },
];

// IPv4 for a given VM, grouped by spoke
const SPOKE: Record<string, string> = { erp: '10.20.1', crm: '10.20.2', dp: '10.20.3', hub: '10.10.1', avd: '10.30.1', devops: '10.40.1', mon: '10.10.4', int: '10.20.5', mig: '10.50.1' };
const privateIp = (vm: string, i: number) => `${SPOKE[vm.split('-')[1]] ?? '10.60.1'}.${4 + i}`;
const publicIp = (name: string) => { const g = rngFor('pubip', name); return `${g.pick([20, 51, 52, 40, 4, 13, 20, 74])}.${g.int(40, 250)}.${g.int(1, 254)}.${g.int(2, 250)}`; };

const network: Domain = (ctx: Ctx, w: number) => {
  const out = empty();
  const orphanLife = (key: string, resolved = 0.28, added = 0.18) => lifeFor(ctx, key, resolved, added);
  const nsgs = NSGS.filter(n => !n.orphan || present(orphanLife(n.name), w));

  // ── NSG report ──
  out.az['Az-Report-NSG.ps1'] = nsgs.map(n => {
    const rg = rgNamed(ctx, n.rg);
    const custom = n.inbound + n.outbound;
    return azRow(rg, {
      Name: n.name, ResourceGroup: rg.name, Subnets: n.subnets.join(', '), SubnetCount: n.subnets.length, NICCount: n.nics,
      InboundRules: n.inbound, OutboundRules: n.outbound, CustomRules: custom, FlowLogs: !!n.flow, FlowLogStorage: n.flow,
      Status: n.subnets.length === 0 && n.nics === 0 ? 'ORPHANED' : custom === 0 ? 'DEFAULT ONLY' : 'IN USE',
    });
  });
  out.kql['Network-Security-Groups.kql'] = nsgs.filter(n => n.subnets.length === 0 && n.nics === 0).map(n => {
    const rg = rgNamed(ctx, n.rg);
    const tags = tagsOf(rg);
    return {
      name: n.name, subscriptionId: rg.sub.id, Resource: armId(rg, 'Microsoft.Network', 'networkSecurityGroups', n.name), resourceGroup: rg.name.toLowerCase(), location: rg.location, tags: argTags(tags),
      Details: details(ctx, rg, 'microsoft.network/networksecuritygroups', n.name, { properties: { provisioningState: 'Succeeded', securityRules: [], defaultSecurityRules: [] } }, tags),
    };
  });

  // ── Inbound rules open to the internet on management ports (KQL, governance) ──
  out.kql['Exposed-Internet-Ports.kql'] = nsgs.flatMap(n => (n.exposed ?? []).map(e => ({ n, e }))).map(({ n, e }) => {
    const rg = rgNamed(ctx, n.rg);
    return { subscriptionId: rg.sub.id, resourceGroup: rg.name.toLowerCase(), nsg: n.name, ruleName: e.rule, priority: e.priority, sourceSingle: e.src, sourceMany: [], portSingle: e.port, portMany: [] };
  }).sort((a, b) => a.subscriptionId.localeCompare(b.subscriptionId) || a.resourceGroup.localeCompare(b.resourceGroup) || a.nsg.localeCompare(b.nsg));

  // ── NICs: one per VM, plus orphaned ones ──
  const nicRows: any[] = VMS.map((vm, i) => {
    const rg = rgNamed(ctx, vm.rg);
    const profile = vmProfileAt(vm, w);
    const g = rngFor('nic', vm.name, w);
    const gb = profile === 'dealloc' ? 0 : profile === 'inactive' ? g.float(0, 0.01, 3) : profile === 'oversized' ? g.float(0.4, 6) : g.float(3, 240);
    const hasPip = PIPS.some(p => p.to === `NIC: nic-${vm.name}-01`);
    const traffic = round(gb, 2);
    return azRow(rg, {
      NicName: `nic-${vm.name}-01`, ResourceGroup: rg.name.toUpperCase(), AttachedTo: `VM: ${vm.name}`, PrivateIPs: privateIp(vm.name, i % 40), HasPublicIP: hasPip,
      TrafficInGB: traffic, TrafficOutGB: round(traffic * g.float(0.4, 1.6), 2), Status: traffic > 0.01 || g.chance(0) ? 'ACTIVE' : 'INACTIVE',
    });
  });
  const orphanNics = [
    { name: 'nic-vm-erp-app-old-01-01', rg: 'rg-erp-prod-weu-001' }, { name: 'nic-vm-crm-web-03-01', rg: 'rg-crm-prod-weu-001' },
    { name: 'nic-vm-old-web-01-01', rg: 'rg-webshop-prod-weu-001' }, { name: 'nic-vm-old-web-02-01', rg: 'rg-webshop-prod-weu-001' },
    { name: 'nic-vm-dp-poc-01-01', rg: 'rg-data-platform-dev-weu-001' }, { name: 'nic-hackathon-gpu-01', rg: 'rg-hackathon-q3-weu-001' },
  ].map(n => ({ ...n, life: orphanLife('nic' + n.name, 0.3, 0.1) })).filter(n => present(n.life, w));
  orphanNics.forEach((n, i) => {
    const rg = rgNamed(ctx, n.rg);
    nicRows.push(azRow(rg, { NicName: n.name, ResourceGroup: rg.name.toUpperCase(), AttachedTo: 'ORPHANED', PrivateIPs: `10.${20 + (i % 3)}.${9 + i}.${5 + i}`, HasPublicIP: false, TrafficInGB: 0, TrafficOutGB: 0, Status: 'ORPHANED' }));
  });
  out.kql['Network-Interfaces.kql'] = orphanNics.map(n => {
    const rg = rgNamed(ctx, n.rg);
    const tags = tagsOf(rg);
    return {
      name: n.name, subscriptionId: rg.sub.id, Resource: armId(rg, 'Microsoft.Network', 'networkInterfaces', n.name), resourceGroup: rg.name.toLowerCase(), location: rg.location, kind: null, tags: argTags(tags),
      Details: details(ctx, rg, 'microsoft.network/networkinterfaces', n.name, { properties: { provisioningState: 'Succeeded', hostedWorkloads: [], ipConfigurations: [{ name: 'ipconfig1', properties: { privateIPAllocationMethod: 'Dynamic', primary: true } }], enableAcceleratedNetworking: false, nicType: 'Standard' } }, tags),
    };
  });

  // ── Public IPs (second result set of the same script) ──
  const pips = PIPS.filter(p => p.to !== 'UNASSIGNED' || present(orphanLife('pip' + p.name, 0.3, 0.12), w));
  const pipRows = pips.map(p => {
    const rg = rgNamed(ctx, p.rg);
    const g = rngFor('pip', p.name, w);
    const mb = p.traffic === 'high' ? round(g.float(2_000, 90_000), 1) : p.traffic === 'low' ? round(g.float(2, 140), 1) : 0;
    const syn = p.traffic === 'high' ? g.int(40_000, 2_000_000) : p.traffic === 'low' ? g.int(0, 900) : 0;
    const status = p.to === 'UNASSIGNED' ? 'UNASSIGNED' : mb > 1 || syn > 0 ? 'ACTIVE' : 'ASSIGNED/NO TRAFFIC';
    return azRow(rg, { IpAddress: p.to === 'UNASSIGNED' && p.alloc === 'Dynamic' ? 'Not Assigned' : publicIp(p.name), ResourceGroup: rg.name.toUpperCase(), Sku: p.sku, Allocation: p.alloc, AssociatedTo: p.to, TrafficMB: mb, SynCount: syn, Status: status });
  });
  out.az['Az-Report-NICnPublicIP.ps1'] = [...nicRows, ...pipRows];
  out.kql['Public-IPs.kql'] = pips.filter(p => p.to === 'UNASSIGNED').map(p => {
    const rg = rgNamed(ctx, p.rg);
    const tags = tagsOf(rg);
    return {
      name: p.name, subscriptionId: rg.sub.id, Resource: armId(rg, 'Microsoft.Network', 'publicIPAddresses', p.name), resourceGroup: rg.name.toLowerCase(), location: rg.location, Type: p.sku, AllocationMethod: p.alloc, tags: argTags(tags),
      Details: details(ctx, rg, 'microsoft.network/publicipaddresses', p.name, { sku: { name: p.sku, tier: 'Regional' }, properties: { publicIPAllocationMethod: p.alloc, publicIPAddressVersion: 'IPv4', idleTimeoutInMinutes: 4, ipConfiguration: '', natGateway: '', publicIPPrefix: '' } }, tags),
    };
  });
  // NICs that carry a public IP (governance exposure view)
  out.kql['Public-IP-Info.kql'] = pips.filter(p => p.to.startsWith('NIC: ')).map(p => {
    const rg = rgNamed(ctx, p.rg);
    const nicName = p.to.replace('NIC: ', '');
    return { subscriptionId: rg.sub.id, resourceGroup: rg.name.toLowerCase(), nic: nicName, location: rg.location, pipId: armId(rg, 'Microsoft.Network', 'publicIPAddresses', p.name) };
  });

  // ── VPN gateways ──
  const VPN = [
    { name: 'vpng-hub-prod-weu-01', rg: 'rg-hub-network-prod-weu-001', sku: 'VpnGw1', connections: 3, connected: 2, active: true },
    { name: 'vpng-legacy-site-neu-01', rg: 'rg-hub-network-prod-neu-001', sku: 'VpnGw1', connections: 0, connected: 0, active: false },
  ];
  out.az['Az-Report-VPNGateway.ps1'] = VPN.map(v => {
    const rg = rgNamed(ctx, v.rg);
    const g = rngFor('vpn', v.name, w);
    const ing = v.active ? round(g.float(60, 420), 2) : 0, eg = v.active ? round(g.float(120, 900), 2) : 0;
    const status = v.connections === 0 ? 'IDLE' : v.connected === 0 && eg === 0 && ing === 0 ? 'IDLE' : eg < 0.01 && ing < 0.01 ? 'LOW ACTIVITY' : 'ACTIVE';
    return azRow(rg, { Name: v.name, ResourceGroup: rg.name, Location: rg.location, Sku: v.sku, VpnType: 'RouteBased', Connections: v.connections, ConnectedNow: v.connected, IngressGB30d: ing, EgressGB30d: eg, AvgBandwidthKBps: v.active ? round(g.float(180, 1400)) : 0, Status: status });
  });
  out.kql['Virtual-Network-Gateways.kql'] = VPN.filter(v => v.connections === 0).map(v => {
    const rg = rgNamed(ctx, v.rg);
    const tags = tagsOf(rg);
    return {
      name: v.name, subscriptionId: rg.sub.id, Resource: armId(rg, 'Microsoft.Network', 'virtualNetworkGateways', v.name), resourceGroup: rg.name.toLowerCase(), location: rg.location, GatewayType: 'Vpn', SKU: v.sku, Tier: v.sku, tags: argTags(tags),
      Details: details(ctx, rg, 'microsoft.network/virtualnetworkgateways', v.name, { properties: { gatewayType: 'Vpn', vpnType: 'RouteBased', sku: { name: v.sku, tier: v.sku, capacity: 2 }, activeActive: false, enableBgp: false } }, tags),
    };
  });

  // ── Unused network resources (KQL): one small list per query, each with its own lifecycle ──
  type Orphan = { name: string; rg: string; extra?: Record<string, any>; props?: Record<string, any>; sku?: any };
  const list = (file: string, type: string, provider: string, armType: string, items: Orphan[], shape: (o: Orphan, rg: ReturnType<typeof rgNamed>, tags: Record<string, string>, id: string, d: Record<string, any>) => Record<string, any>) => {
    out.kql[file] = items.filter(o => present(orphanLife(file + o.name), w)).map(o => {
      const rg = rgNamed(ctx, o.rg);
      const tags = tagsOf(rg);
      const id = armId(rg, provider, armType, o.name);
      const d = details(ctx, rg, type, o.name, { sku: o.sku ?? null, properties: o.props ?? {} }, tags);
      return shape(o, rg, tags, id, d);
    });
  };
  const std = (o: Orphan, rg: any, tags: any, id: string, d: any, extra: Record<string, any> = {}) => ({ name: o.name, subscriptionId: rg.sub.id, Resource: id, resourceGroup: rg.name.toLowerCase(), location: rg.location, ...extra, tags: argTags(tags), Details: d });

  list('Application-Gateways.kql', 'microsoft.network/applicationgateways', 'Microsoft.Network', 'applicationGateways', [{ name: 'agw-poc-iot-neu-01', rg: 'rg-poc-iot-neu-001', sku: { name: 'WAF_v2', tier: 'WAF_v2', capacity: 2 }, props: { backendAddressPools: [{ name: 'appGatewayBackendPool', properties: { backendAddresses: [] } }] } }],
    (o, rg, tags, id, d) => ({ name: o.name, subscriptionId: rg.sub.id, Resource: id, resourceGroup: rg.name.toLowerCase(), location: rg.location, SKUTier: 'WAF_v2', SKUCapacity: 2, tags: argTags(tags), Details: d }));
  list('DDoS-Protections.kql', 'microsoft.network/ddosprotectionplans', 'Microsoft.Network', 'ddosProtectionPlans', [{ name: 'ddos-azpilot-prod', rg: 'rg-hub-network-prod-weu-001', props: { provisioningState: 'Succeeded' } }], (o, rg, t, id, d) => std(o, rg, t, id, d));
  list('Front-Door-WAF-Policy.kql', 'microsoft.network/frontdoorwebapplicationfirewallpolicies', 'Microsoft.Network', 'frontdoorWebApplicationFirewallPolicies', [{ name: 'wafpolicylegacyfd', rg: 'rg-webshop-prod-weu-001', sku: { name: 'Premium_AzureFrontDoor' }, props: { securityPolicyLinks: [] } }],
    (o, rg, tags, id, d) => ({ name: o.name, Resource: id, resourceGroup: rg.name.toLowerCase(), location: rg.location, subscriptionId: rg.sub.id, Sku: 'Premium_AzureFrontDoor', tags: argTags(tags), Details: d }));
  list('IP-Groups.kql', 'microsoft.network/ipgroups', 'Microsoft.Network', 'ipGroups', [{ name: 'ipg-onprem-old-ranges', rg: 'rg-hub-network-prod-weu-001', props: { ipAddresses: ['192.168.40.0/24', '192.168.41.0/24'], firewalls: [], firewallPolicies: [] } }], (o, rg, t, id, d) => std(o, rg, t, id, d));
  list('Load-Balancers.kql', 'microsoft.network/loadbalancers', 'Microsoft.Network', 'loadBalancers', [{ name: 'lb-legacy-test', rg: 'rg-erp-test-weu-001', sku: { name: 'Standard', tier: 'Regional' }, props: { backendAddressPools: [], inboundNatRules: [] } }],
    (o, rg, tags, id, d) => std(o, rg, tags, id, d, { Type: 'Standard' }));
  list('NAT-Gateways.kql', 'microsoft.network/natgateways', 'Microsoft.Network', 'natGateways', [{ name: 'natgw-poc-iot-neu-01', rg: 'rg-poc-iot-neu-001', sku: { name: 'Standard', tier: 'Regional' } }],
    (o, rg, tags, id, d) => std(o, rg, tags, id, d, { Sku: 'Standard', Tier: 'Regional' }));
  list('Private-DNS-zones.kql', 'microsoft.network/privatednszones', 'Microsoft.Network', 'privateDnsZones', [
    { name: 'privatelink.blob.core.windows.net', rg: 'rg-data-platform-dev-weu-001', props: { numberOfRecordSets: 2, numberOfVirtualNetworkLinks: 0 } },
    { name: 'privatelink.database.windows.net', rg: 'rg-erp-test-weu-001', props: { numberOfRecordSets: 3, numberOfVirtualNetworkLinks: 0 } },
    { name: 'azpilot-old.internal', rg: 'rg-temp-migration-test', props: { numberOfRecordSets: 11, numberOfVirtualNetworkLinks: 0 } },
  ], (o, rg, tags, id, d) => std(o, rg, tags, id, d, { NumberOfRecordSets: o.props!.numberOfRecordSets }));
  list('Route-Tables.kql', 'microsoft.network/routetables', 'Microsoft.Network', 'routeTables', [{ name: 'rt-spoke-legacy', rg: 'rg-hub-network-prod-weu-001', props: { routes: [{ name: 'to-fw', properties: { addressPrefix: '0.0.0.0/0', nextHopType: 'VirtualAppliance' } }] } }, { name: 'rt-poc-iot', rg: 'rg-poc-iot-neu-001', props: { routes: [] } }], (o, rg, t, id, d) => std(o, rg, t, id, d));
  list('Traffic-Manager-Profiles.kql', 'microsoft.network/trafficmanagerprofiles', 'Microsoft.Network', 'trafficManagerProfiles', [{ name: 'tm-webshop-failover', rg: 'rg-webshop-prod-weu-001', props: { endpoints: [], profileStatus: 'Enabled', trafficRoutingMethod: 'Priority' } }], (o, rg, t, id, d) => std(o, rg, t, id, d));
  list('Virtual-Networks.kql', 'microsoft.network/virtualnetworks', 'Microsoft.Network', 'virtualNetworks', [{ name: 'vnet-test-1', rg: 'rg-test-1', props: { addressSpace: { addressPrefixes: ['10.99.0.0/16'] }, subnets: [] } }], (o, rg, t, id, d) => std(o, rg, t, id, d));

  // Private endpoints that lost their target
  const peDefs = [
    { name: 'pe-sqlerp-test-weu', rg: 'rg-erp-test-weu-001', svc: 'sql-erp-test-weu-01', type: 'microsoft.sql/servers', group: 'sqlServer', vnet: 'vnet-spoke-erp-nonprod-weu', subnet: 'snet-private-endpoints' },
    { name: 'pe-stdpdev-blob-weu', rg: 'rg-data-platform-dev-weu-001', svc: 'stdpdevoldweu001', type: 'microsoft.storage/storageaccounts', group: 'blob', vnet: 'vnet-spoke-dp-nonprod-weu', subnet: 'snet-private-endpoints' },
    { name: 'pe-kv-migration-weu', rg: 'rg-temp-migration-test', svc: 'kv-migration-old', type: 'microsoft.keyvault/vaults', group: 'vault', vnet: 'vnet-spoke-erp-nonprod-weu', subnet: 'snet-private-endpoints' },
  ];
  list('Private-Endpoints.kql', 'microsoft.network/privateendpoints', 'Microsoft.Network', 'privateEndpoints', peDefs.map(p => ({ name: p.name, rg: p.rg, extra: p })), (o, rg, tags, id, d) => {
    const p = o.extra as (typeof peDefs)[number];
    const vnetId = `/subscriptions/${rg.sub.id}/resourceGroups/${rg.name}/providers/Microsoft.Network/virtualNetworks/${p.vnet}`;
    return { name: o.name, subscriptionId: rg.sub.id, Resource: id, resourceGroup: rg.name.toLowerCase(), location: rg.location, serviceName: p.svc, serviceTypeEnum: p.type, groupIds: p.group, vnetId, vnetName: p.vnet, subnetId: `${vnetId}/subnets/${p.subnet}`, subnetName: p.subnet, tags: argTags(tags), Details: d };
  });

  // Subnets with nothing connected
  const subnetDefs = [
    { vnet: 'vnet-spoke-erp-nonprod-weu', rg: 'rg-erp-test-weu-001', subnet: 'snet-reserved-01' }, { vnet: 'vnet-spoke-erp-prod-weu', rg: 'rg-erp-prod-weu-001', subnet: 'snet-erp-legacy' },
    { vnet: 'vnet-spoke-crm-prod-weu', rg: 'rg-crm-prod-weu-001', subnet: 'snet-crm-spare' }, { vnet: 'vnet-spoke-dp-nonprod-weu', rg: 'rg-data-platform-dev-weu-001', subnet: 'snet-dp-scratch' },
    { vnet: 'vnet-poc-iot-neu', rg: 'rg-poc-iot-neu-001', subnet: 'default' },
  ];
  out.kql['Subnets.kql'] = subnetDefs.filter(s => present(orphanLife('subnet' + s.subnet, 0.28, 0.12), w)).map(s => {
    const rg = rgNamed(ctx, s.rg);
    const vnetId = armId(rg, 'Microsoft.Network', 'virtualNetworks', s.vnet);
    return {
      name: s.vnet, subscriptionId: rg.sub.id, SubnetName: s.subnet, vNetId: vnetId, SubnetId: `${vnetId}/subnets/${s.subnet}`, resourceGroup: rg.name.toLowerCase(), location: rg.location, vNetName: s.vnet,
      Details: details(ctx, rg, 'microsoft.network/virtualnetworks', s.vnet, { properties: { addressSpace: { addressPrefixes: ['10.20.0.0/16'] }, subnets: [{ name: s.subnet, properties: { addressPrefix: '10.20.9.0/27', delegations: [], privateEndpointNetworkPolicies: 'Disabled' } }] } }, tagsOf(rg)),
    };
  });

  void stable;
  return out;
};

export default network;
