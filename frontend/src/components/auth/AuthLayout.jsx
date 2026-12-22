import { Link } from 'react-router-dom';
import Brand from '../Brand';

export default function AuthLayout({ title, description, children }) {
    return (
        <main className="flex min-h-dvh items-center justify-center bg-gray-50 px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
            <div className="w-full max-w-md space-y-8">
                <div>
                    <div className="flex justify-center">
                        <Link to="/"><Brand /></Link>
                    </div>
                    <h1 className="mt-6 text-center text-3xl font-extrabold text-gray-900">{title}</h1>
                    {description && <p className="mt-2 text-center text-sm text-gray-600">{description}</p>}
                </div>
                {children}
            </div>
        </main>
    );
}
