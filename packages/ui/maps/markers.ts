/** Marcadores do mapa (SVG), sem metadados. Gerado a partir de `marcadores/claro|escuro`. */
export const MARKER_SVG = {
  light: {
    busy: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" fill="#131713" stroke="#FFFFFF" stroke-width="5" /><g transform="translate(14 15) scale(1.5)"><g fill="none" stroke="#CBFA38" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="5" cy="16" r="3.3" /><circle cx="19" cy="16" r="3.3" /><path d="M5 16 L9.5 10 H14.5 L19 16" /><path d="M14.5 10 L16.5 6 H19" /><path d="M9.5 10 L8 7.5 H5.5" /><path d="M11 13.5 H14" /></g></g></svg>',
    free: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><circle cx="20" cy="20" r="15" fill="#CBFA38" stroke="#131713" stroke-width="5" /></svg>',
    origin:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="11" fill="#FFFFFF" stroke="#131713" stroke-width="6" /></svg>',
    destination:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 42 42"><rect x="4" y="4" width="34" height="34" rx="11" fill="#131713" stroke="#FFFFFF" stroke-width="4" /><rect x="15" y="15" width="12" height="12" rx="4" fill="#CBFA38" /></svg>',
  },
  dark: {
    busy: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" fill="#CBFA38" stroke="#161A16" stroke-width="5" /><g transform="translate(14 15) scale(1.5)"><g fill="none" stroke="#131713" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="5" cy="16" r="3.3" /><circle cx="19" cy="16" r="3.3" /><path d="M5 16 L9.5 10 H14.5 L19 16" /><path d="M14.5 10 L16.5 6 H19" /><path d="M9.5 10 L8 7.5 H5.5" /><path d="M11 13.5 H14" /></g></g></svg>',
    free: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><circle cx="20" cy="20" r="15" fill="#FFFFFF" stroke="#161A16" stroke-width="5" /></svg>',
    origin:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="11" fill="#161A16" stroke="#FFFFFF" stroke-width="6" /></svg>',
    destination:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 42 42"><rect x="4" y="4" width="34" height="34" rx="11" fill="#CBFA38" stroke="#161A16" stroke-width="4" /><rect x="15" y="15" width="12" height="12" rx="4" fill="#131713" /></svg>',
  },
} as const;
