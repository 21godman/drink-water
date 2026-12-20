import type { AquariumZoneId } from "../types";

export function NavAquariumIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
      <rect
        x="3.5"
        y="6"
        width="17"
        height="13.5"
        rx="5"
        stroke="currentColor"
        strokeWidth="1.9"
      />
      <path
        d="M5.5 6.4L7.2 4.2H16.8L18.5 6.4"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M4 12.2C6.4 10.7 8.8 13.7 12 12.2C15.2 10.7 17.6 13.7 20 12.2"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <circle cx="9.2" cy="15.7" r="1.2" fill="currentColor" />
      <circle cx="15" cy="9.5" r="0.9" fill="currentColor" />
    </svg>
  );
}

export function ZoneAccentIcon({ id }: { id: AquariumZoneId }) {
  switch (id) {
    case "sunlit_shallows":
      return (
        <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <circle cx="10" cy="8.5" r="3.6" fill="#F2C864" stroke="#4A3F38" strokeWidth="1.4" />
          <path d="M10 2.5V3.7M4.8 4.6L5.7 5.4M15.2 4.6L14.3 5.4" stroke="#D6943B" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M2.5 14.2C5 12.6 7.5 15.8 10 14.2C12.5 12.6 15 15.8 17.5 14.2" stroke="#3495BC" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
    case "pastel_coral":
      return (
        <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path
            d="M10 16.5V7.5M10 11.2L6.8 8.2M10 9.6L13.4 6.6M6.8 12.6L4.6 11M13.2 12.8L15.4 10.6"
            stroke="#DF7F76"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <circle cx="6.5" cy="7.9" r="1.2" fill="#F7BDB4" />
          <circle cx="13.7" cy="6.2" r="1.2" fill="#F7BDB4" />
        </svg>
      );
    case "emerald_kelp":
      return (
        <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path
            d="M6.8 17C5.4 13.8 8.2 11.8 6.8 8.5C5.9 6.3 6.8 4.5 7.8 3.2"
            stroke="#3E8E6E"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M13.2 17C14.6 13.8 11.8 11.4 13.2 8.2C14.1 6.2 13.4 4.8 12.4 3.6"
            stroke="#59AA87"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="10.2" cy="6.5" r="1.1" fill="#A9E2F5" />
        </svg>
      );
    case "aurora_abyss":
      return (
        <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path
            d="M3 10.8C5.8 7 8.4 11.5 11.5 8C13.6 5.6 15.8 7.2 17 5.2"
            stroke="#6CD4C5"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M3.5 14C6.8 10.5 10.5 14.5 16.5 10"
            stroke="#8FA8F8"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <circle cx="6.2" cy="5" r="1.1" fill="#FBE192" />
          <circle cx="14.5" cy="14.5" r="0.9" fill="#FBE192" />
        </svg>
      );
  }
}
