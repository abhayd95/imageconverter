function FormatSelector({ value, onChange, disabled }) {
  const formats = [
    { value: 'jpg', label: 'JPG', icon: '🖼️' },
    { value: 'png', label: 'PNG', icon: '🖼️' },
    { value: 'webp', label: 'WebP', icon: '🖼️' },
    { value: 'gif', label: 'GIF', icon: '🖼️' },
    { value: 'bmp', label: 'BMP', icon: '🖼️' },
    { value: 'tiff', label: 'TIFF', icon: '🖼️' },
    { value: 'avif', label: 'AVIF', icon: '🖼️' },
  ];

  return (
    <div className="space-y-2">
      <label className="block text-sm font-semibold text-gray-700">
        Output Format
      </label>
      <div className="flex flex-wrap gap-2">
        {formats.map((format) => (
          <button
            key={format.value}
            onClick={() => !disabled && onChange(format.value)}
            disabled={disabled}
            className={`
              flex-1 min-w-[100px] px-4 py-3 rounded-lg font-medium transition-all
              ${value === format.value
                ? 'bg-blue-600 text-white shadow-md'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }
              ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
            `}
          >
            <span className="mr-2">{format.icon}</span>
            {format.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export default FormatSelector;

