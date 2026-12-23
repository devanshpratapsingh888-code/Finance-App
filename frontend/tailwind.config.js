/** @type {import('tailwindcss').Config} */
export default {
    content: [
        "./index.html",
        "./src/**/*.{js,ts,jsx,tsx}",
    ],
    theme: {
        extend: {
            colors: {
                primary: {
                    DEFAULT: "#226343",
                    hover: "#184b32",
                },
                background: "#f5f7f4",
                card: "#FFFFFF",
                text: {
                    primary: "#182821",
                    secondary: "#536259"
                }
            },
            fontFamily: {
                sans: ['Inter', 'sans-serif'],
            },
            borderRadius: {
                'lg': '0.625rem',
                'xl': '0.875rem',
            }
        },
    },
    plugins: [],
}
