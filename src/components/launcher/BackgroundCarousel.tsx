interface BackgroundCarouselProps {
  imageUrl: string | null;
  onImageError: () => void;
}

export function BackgroundCarousel({
  imageUrl,
  onImageError,
}: BackgroundCarouselProps) {
  if (!imageUrl) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      <img
        src={imageUrl}
        alt="原神主视觉背景"
        draggable={false}
        decoding="async"
        onError={onImageError}
        className="absolute inset-0 h-full w-full object-cover object-center brightness-[1.02] contrast-[1.01] saturate-[1.02]"
      />
    </div>
  );
}
