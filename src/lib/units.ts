/** Sizes are kept in feet inside the app and its database, and shown and entered in metres. */
export const toFeet = (metres: number) => Math.round((metres / 0.3048) * 1000) / 1000;
export const toMetres = (feet: number) => feet * 0.3048;
export const toSquareFeet = (squareMetres: number) => Math.round(squareMetres * 10.7639);
export const toSquareMetres = (squareFeet: number) => squareFeet / 10.7639;

/** "4.25 m", without trailing zeros */
export const showLength = (feet: number) => `${Number(toMetres(feet).toFixed(2))} m`;
export const showArea = (squareFeet: number) => `${Math.round(toSquareMetres(squareFeet)).toLocaleString("en-US")} m²`;
