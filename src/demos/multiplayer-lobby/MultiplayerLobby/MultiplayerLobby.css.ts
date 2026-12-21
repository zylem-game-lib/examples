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
  borderWidth: '26px 33px',
  borderImage: 'var(--lobby-panel) 26 33 fill',
  fontFamily: '"Zylem Gauge", monospace',
  imageRendering: 'pixelated',
  color: '#ffedcf',
});

export const title = style({
  margin: '0 0 0.5rem',
  font: '32px/1.15 "Zylem Foundry Color", monospace',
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
  color: '#ffbd6b',
});

export const input = style({
  width: '100%',
  boxSizing: 'border-box',
  padding: '0.5rem 0.65rem',
  border: '2px solid #716359',
  background: '#101016',
  color: '#fff3ed',
  font: 'inherit',
  selectors: {
    '&:focus': { outline: '2px solid #ffbd6b', outlineOffset: '1px' },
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
  borderColor: '#fff3ed',
  boxShadow: '0 0 0 2px #d54419',
});

export const enter = style({
  width: '100%',
  boxSizing: 'border-box',
  textAlign: 'center',
  marginTop: '0.25rem',
  border: 'solid transparent',
  borderWidth: '10px 14px',
  borderImage: 'var(--join-normal) 10 14 fill',
  background: 'transparent',
  font: '20px/1 "Zylem Gauge", monospace',
  cursor: 'pointer',
  color: '#fff6dc',
  selectors: {
    '&:hover, &:focus-visible': { borderImageSource: 'var(--join-focused)' },
    '&:active': { borderImageSource: 'var(--join-pressed)' },
  },
});

globalStyle(`${input}::placeholder`, { color: '#c3aba0' });
