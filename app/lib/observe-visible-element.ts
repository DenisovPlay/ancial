/** Сообщает о видимости элемента только в активной вкладке. */
export function observeVisibleElement(element: Element, onChange: (visible: boolean) => void) {
  let intersecting = typeof IntersectionObserver === 'undefined';
  const notify = () => onChange(intersecting && !document.hidden);
  const observer = intersecting ? null : new IntersectionObserver(([entry]) => {
    intersecting = entry.isIntersecting;
    notify();
  });

  observer?.observe(element);
  document.addEventListener('visibilitychange', notify);
  notify();
  return () => {
    observer?.disconnect();
    document.removeEventListener('visibilitychange', notify);
  };
}
