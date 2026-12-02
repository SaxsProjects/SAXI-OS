/** Small line icons in the Team Hub style (24px grid, 2px stroke). */
type P = { size?: number };
const base = (size = 18) => ({
  width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true,
});

export const IconHome = ({ size }: P) => (<svg {...base(size)}><path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z" /></svg>);
export const IconHub = ({ size }: P) => (<svg {...base(size)}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9h18M8 14h4" /></svg>);
export const IconCommand = ({ size }: P) => (<svg {...base(size)}><path d="m4 17 6-6-6-6M12 19h8" /></svg>);
export const IconAgents = ({ size }: P) => (<svg {...base(size)}><rect x="4" y="7" width="16" height="12" rx="3" /><path d="M12 3v4M9 13h.01M15 13h.01" /></svg>);
export const IconCheck = ({ size }: P) => (<svg {...base(size)}><path d="M20 6 9 17l-5-5" /></svg>);
export const IconX = ({ size }: P) => (<svg {...base(size)}><path d="M18 6 6 18M6 6l12 12" /></svg>);
export const IconMenu = ({ size }: P) => (<svg {...base(size)}><path d="M4 6h16M4 12h16M4 18h16" /></svg>);
export const IconLock = ({ size }: P) => (<svg {...base(size)}><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>);
export const IconRefresh = ({ size }: P) => (<svg {...base(size)}><path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5" /></svg>);
export const IconLogout = ({ size }: P) => (<svg {...base(size)}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" /></svg>);
export const IconEye = ({ size }: P) => (<svg {...base(size)}><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>);
export const IconEyeOff = ({ size }: P) => (<svg {...base(size)}><path d="M10.7 5.1A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-2.2 3.1M6.6 6.6A17.3 17.3 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2M2 2l20 20" /></svg>);
