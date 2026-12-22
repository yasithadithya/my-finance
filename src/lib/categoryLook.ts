/** Icons a category can use (24px grid, same line style as ICONS). */
export const CATEGORY_ICONS = {
  food: "M7 3v7M4.5 3v4.5a2.5 2.5 0 0 0 5 0V3M7 10v11M17 21v-7M17 14c-2 0-3-1.5-3-5s1.5-6 3-6z",
  cart: "M3 4h2.5l2 11h10l2-7.5H6.2M9 19.5v.01M16 19.5v.01",
  bus: "M5 5.5A1.5 1.5 0 0 1 6.5 4h11A1.5 1.5 0 0 1 19 5.5V17H5zM5 11.5h14M8 17v2.5M16 17v2.5M8 14.3v.01M16 14.3v.01",
  bolt: "M13 3 5 13.5h6L10.5 21 19 10.5h-6z",
  play: "M4 5h16v12H4zM10.5 8.5v5l4-2.5zM8 20.5h8",
  bag: "M5.5 8h13l1 12.5h-15zM9 10.5V7a3 3 0 0 1 6 0v3.5",
  heart: "M12 20s-8-4.8-8-10.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5C20 15.2 12 20 12 20z",
  ticket: "M3.5 7h17v3.5a1.5 1.5 0 0 0 0 3V17h-17v-3.5a1.5 1.5 0 0 0 0-3zM14 7v2M14 11v2M14 15v2",
  people: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14a6 6 0 0 1 3.5 6",
  home: "M4 10.5 12 4l8 6.5V20H4zM10 20v-5.5h4V20",
  phone: "M7.5 3h9v18h-9zM11 18h2",
  book: "M12 6.5C10 5 7 4.5 4 5v13.5c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5zM12 6.5V20",
  plane: "M21 3 3 10.5l6.5 3L12.5 20zM21 3 9.5 13.5",
  gift: "M4 9h16v4H4zM5.5 13v7.5h13V13M12 9v11.5M12 9C9 9 7 7.5 7.5 5.5S11 4.5 12 9zM12 9c3 0 5-1.5 4.5-3.5S13 4.5 12 9z",
  cup: "M5 8h12v6a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5zM17 9.5h1.5a2.5 2.5 0 0 1 0 5H17M9 3v2M13 3v2",
  tag: "M4 4h8l8.5 8.5-8 8L4 12zM8 8v.01",
} as const;

export const CATEGORY_COLORS = {
  orange: "#f08300",
  yellow: "#b98900",
  green: "#2f9e4f",
  teal: "#1d98ad",
  blue: "#1f7ae0",
  indigo: "#5856d6",
  purple: "#a04fd0",
  pink: "#e0528f",
  red: "#dd4b43",
  gray: "#7f7f86",
} as const;

export type CategoryIcon = keyof typeof CATEGORY_ICONS;
export type CategoryColor = keyof typeof CATEGORY_COLORS;

export const iconPath = (key: string) => CATEGORY_ICONS[key as CategoryIcon] ?? CATEGORY_ICONS.tag;
export const colorOf = (key: string) => CATEGORY_COLORS[key as CategoryColor] ?? CATEGORY_COLORS.gray;
