import type { ComponentDef, PropDef, SlotDef, TypeNode } from './ir.ts';

/** Moves renderable props (`node`, or a union containing `node`) into slots. */
export function normalize(component: ComponentDef): ComponentDef {
  const props: Record<string, PropDef> = {};
  const slots: Record<string, SlotDef> = { ...component.slots };

  for (const [name, prop] of Object.entries(component.props)) {
    if (isRenderable(prop.type)) {
      slots[name] = {
        ...(prop.description ? { description: prop.description } : {}),
        required: prop.required,
        multiple: name === 'children',
        accepts: 'any',
      };
    } else {
      props[name] = prop;
    }
  }
  return { ...component, props, slots };
}

function isRenderable(type: TypeNode): boolean {
  return (
    type.kind === 'node' ||
    (type.kind === 'union' && type.members.some((member) => member.kind === 'node'))
  );
}
