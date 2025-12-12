function ImagePreview({ images, onDownload }) {
  if (images.length === 0) return null;

  return (
    <div className="bg-white rounded-2xl shadow-xl p-6 md:p-8">
      <h2 className="text-2xl font-bold text-gray-800 mb-6">
        Converted Images ({images.length})
      </h2>
      
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {images.map((image) => {
          if (image.error) {
            return (
              <div
                key={image.id}
                className="border-2 border-red-200 rounded-lg p-4 bg-red-50"
              >
                <p className="text-red-700 font-medium">{image.originalName}</p>
                <div className="text-red-600 text-sm mt-1 whitespace-pre-line">
                  <span className="font-semibold">Error:</span> {image.error}
                </div>
              </div>
            );
          }

          // Map format to correct MIME type for data URL
          const mimeTypes = {
            'jpg': 'image/jpeg',
            'jpeg': 'image/jpeg',
            'png': 'image/png',
            'webp': 'image/webp',
            'gif': 'image/gif',
            'bmp': 'image/bmp',
            'tiff': 'image/tiff',
            'avif': 'image/avif'
          };
          const mimeType = mimeTypes[image.format] || `image/${image.format}`;
          const imageUrl = image.url || (image.data ? `data:${mimeType};base64,${image.data}` : null);

          return (
            <div
              key={image.id}
              className="border-2 border-gray-200 rounded-lg overflow-hidden hover:border-blue-400 transition-all group"
            >
              {imageUrl && (
                <div className="aspect-square bg-gray-100 relative">
                  <img
                    src={imageUrl}
                    alt={image.originalName}
                    className="w-full h-full object-contain"
                  />
                  <div className="absolute inset-0 bg-black bg-opacity-0 group-hover:bg-opacity-50 transition-all flex items-center justify-center">
                    <button
                      onClick={() => onDownload(image)}
                      className="opacity-0 group-hover:opacity-100 bg-blue-600 text-white px-4 py-2 rounded-lg font-medium transition-opacity hover:bg-blue-700"
                    >
                      ⬇️ Download
                    </button>
                  </div>
                </div>
              )}
              <div className="p-3 bg-gray-50">
                <p className="text-sm font-medium text-gray-700 truncate">
                  {image.originalName.replace(/\.[^/.]+$/, '')}.{image.format}
                </p>
                {image.size && (
                  <p className="text-xs text-gray-500 mt-1">
                    {(image.size / 1024).toFixed(2)} KB
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default ImagePreview;

