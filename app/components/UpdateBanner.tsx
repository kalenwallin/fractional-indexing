"use client";

interface UpdateBannerProps {
    show: boolean;
}

export function UpdateBanner({ show }: UpdateBannerProps) {
    if (!show) return null;

    const handleRefresh = () => {
        window.location.reload();
    };

    return (
        <div className="fixed bottom-0 left-0 right-0 bg-blue-600 text-white px-4 py-3 shadow-lg z-50 animate-slide-up">
            <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                    <svg
                        className="w-5 h-5 flex-shrink-0"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                    >
                        <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                        />
                    </svg>
                    <p className="text-sm font-medium">
                        A new version is available!
                    </p>
                </div>
                <button
                    onClick={handleRefresh}
                    className="bg-white text-blue-600 px-4 py-2 rounded-md text-sm font-semibold hover:bg-blue-50 transition-colors flex-shrink-0 cursor-pointer"
                >
                    Refresh Now
                </button>
            </div>
        </div>
    );
}
