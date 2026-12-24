import { type JSX, splitProps } from 'solid-js';

export type IconProps = JSX.SvgSVGAttributes<SVGSVGElement> & {
  className?: string;
};

// Only build-time SVGs from @gravity-ui/icons are used here.
export function createIcon(svg: string) {
  const paths = svg.slice(svg.indexOf('>') + 1, svg.lastIndexOf('</svg>'));
  return function Icon(props: IconProps) {
    const [local, rest] = splitProps(props, ['className']);
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="16"
        height="16"
        viewBox="0 0 16 16"
        fill="none"
        class={local.className}
        {...rest}
        innerHTML={paths}
      />
    );
  };
}
