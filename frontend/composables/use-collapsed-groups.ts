/** Headings of lists that are folded up, remembered on this device. */
export function useCollapsedGroups() {
  const collapsed = useLocalStorage<string[]>("homebox/collapsed-groups", []);

  const isCollapsed = (id: string) => collapsed.value.includes(id);
  function toggle(id: string) {
    collapsed.value = isCollapsed(id) ? collapsed.value.filter(other => other !== id) : [...collapsed.value, id];
  }

  return { isCollapsed, toggle };
}
