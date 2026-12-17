import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
    title: 'E90 Garage | BMW 325i',
    description: '2006 BMW 325i · Mileage, maintenance and service history',
};

export default function RootLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <html lang="en">
            <body>{children}</body>
        </html>
    );
}

