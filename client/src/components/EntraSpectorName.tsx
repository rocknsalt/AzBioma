/** Product name with the BETA marker, shared by the sidebar, page title and Automations. */
export default function EntraSpectorName() {
  // One element, so flex parents (nav links, checkbox labels) keep the marker attached to the name.
  return (
    <span>
      Entra Spector
      <sup className="ml-0.5 text-[9px] font-semibold tracking-wide opacity-70">BETA</sup>
    </span>
  );
}
