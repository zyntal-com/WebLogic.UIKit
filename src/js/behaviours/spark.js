/** data-wui="spark" on an <svg class="wui-spark" data-values="3,5,4">: a small line. The svg's aria-label has to say what it shows. */
export function start(svg) {
  const shape = (name, list) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', name);
    node.setAttribute('points', list);
    return node;
  };
  const draw = () => {
    const values = (svg.dataset.values || '').split(',').filter(Boolean).map(Number).filter(Number.isFinite);
    if (values.length === 0) return svg.replaceChildren();
    if (values.length === 1) values.push(values[0]); // the beginning of a live line
    const [low, high] = [Math.min(...values), Math.max(...values)];
    const points = values.map((value, i) => `${((i / (values.length - 1)) * 100).toFixed(2)},${high === low ? 20 : (38 - ((value - low) / (high - low)) * 36).toFixed(2)}`).join(' ');
    svg.replaceChildren(shape('polygon', `0,40 ${points} 100,40`), shape('polyline', points));
  };
  svg.classList.add('wui-spark');
  svg.setAttribute('viewBox', '0 0 100 40');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.addEventListener('wui:refresh', draw);
  draw();
  return () => {
    svg.removeEventListener('wui:refresh', draw);
    svg.replaceChildren();
  };
}
