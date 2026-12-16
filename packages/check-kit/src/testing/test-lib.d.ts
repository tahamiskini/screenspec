import type { ReactNode } from 'react';

type Children = { children?: ReactNode };

export declare function Card(props: Children & { padding?: 'sm' | 'md' | 'lg' }): ReactNode;
export declare function Title(props: Children & { order?: 1 | 2 | 3 }): ReactNode;
export declare function Button(
  props: Children & {
    variant?: 'filled' | 'light' | 'outline';
    color?: string;
    fullWidth?: boolean;
    gradient?: { from: string; to: string };
    onClick?: () => void;
    leftSection?: ReactNode;
  },
): ReactNode;
export declare const Table: ((props: Children) => ReactNode) & {
  Tr: (props: { label: string }) => ReactNode;
};
export declare function Row(props: Children & { gap?: number }): ReactNode;
