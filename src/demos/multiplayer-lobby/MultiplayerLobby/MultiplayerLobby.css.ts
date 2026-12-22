import { globalStyle, style } from '@vanilla-extract/css';

export const overlay = style({
  position: 'absolute',
  inset: 0,
  zIndex: 55,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '1rem',
  background: '#10112280',
  overflow: 'auto',
});

export const panel = style({
  boxSizing: 'border-box',
  width: 'min(26rem, 100%)',
  maxHeight: '100%',
  overflow: 'auto',
  border: 'solid transparent',
  borderWidth: '23px 34px',
  borderImage: 'var(--lobby-panel) 23 34 fill',
  fontFamily: '"Zylem Comet", monospace',
  imageRendering: 'pixelated',
  color: '#e1f8ff',
});

export const title = style({
  margin: '0 0 0.5rem',
  font: '32px/1.15 "Zylem Orbit Color", monospace',
  textAlign: 'center',
});

export const hint = style({
  margin: '0 0 1rem',
  fontSize: '16px',
  lineHeight: 1.25,
});

export const field = style({
  display: 'flex',
  flexDirection: 'column',
  gap: '0.35rem',
  marginBottom: '0.85rem',
});

export const label = style({
  fontSize: '16px',
  color: '#96eaff',
});

export const input = style({
  width: '100%',
  boxSizing: 'border-box',
  padding: '0.5rem 0.65rem',
  border: '2px solid #3d7ea6',
  background: '#101739',
  color: '#e1f8ff',
  font: 'inherit',
  selectors: {
    '&:focus': { outline: '2px solid #96eaff', outlineOffset: '1px' },
  },
});

export const swatches = style({
  display: 'flex',
  flexWrap: 'wrap',
  gap: '0.45rem',
});

export const swatch = style({
  width: '2rem',
  height: '2rem',
  borderRadius: '999px',
  border: '2px solid transparent',
  cursor: 'pointer',
  padding: 0,
  selectors: {
    '&:hover': {
      filter: 'brightness(1.08)',
    },
  },
});

export const swatchActive = style({
  borderColor: '#e1f8ff',
  boxShadow: '0 0 0 2px #3d7ea6',
});

export const enter = style({
  width: '100%',
  boxSizing: 'border-box',
  textAlign: 'center',
  marginTop: '0.25rem',
  border: 'solid transparent',
  borderWidth: '10px 25px',
  borderImage: 'var(--join-normal) 10 25 fill',
  background: 'transparent',
  font: '20px/1 "Zylem Comet", monospace',
  cursor: 'pointer',
  color: '#101739',
  selectors: {
    '&:hover, &:focus-visible': { borderImageSource: 'var(--join-focused)' },
    '&:active': { borderImageSource: 'var(--join-pressed)' },
  },
});

globalStyle(`${input}::placeholder`, { color: '#7eb8d4' });
