/** @jsxImportSource solid-js */
export function Icon(props: { src: string; size?: number; class?: string }) {
  const size = `${props.size ?? 16}px`;
  return (
    <span
      class={props.class}
      aria-hidden="true"
      style={{
        display: 'inline-block',
        width: size,
        height: size,
        background: 'currentColor',
        mask: `url("${props.src}") center / contain no-repeat`,
      }}
    />
  );
}
