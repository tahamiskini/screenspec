/** The window height content is measured against, in px, whatever height the frame has on screen. */
const REFERENCE_HEIGHT = 480;

/**
 * The height an iframe's content needs (`measure` reads it), taken as if the frame were always `reference`
 * px tall. A frame that is made as tall as its content would otherwise never stop growing with a component
 * as tall as its window (`100vh`): each new height makes the content taller again. The frame's own height is
 * put back before the browser paints. Give the element around the frame a fixed height, so that nothing
 * outside moves meanwhile.
 */
export function frameContentHeight(
  frame: HTMLIFrameElement,
  measure: () => number,
  reference = REFERENCE_HEIGHT,
): number {
  const { height } = frame.style;
  frame.style.height = `${reference}px`;
  const measured = measure();
  frame.style.height = height;
  return measured;
}
