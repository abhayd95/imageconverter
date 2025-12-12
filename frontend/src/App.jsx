import { useState, useCallback } from 'react';
import ImageUploader from './components/ImageUploader';
import FormatSelector from './components/FormatSelector';
import QualitySlider from './components/QualitySlider';
import ConvertButton from './components/ConvertButton';
import ProgressBar from './components/ProgressBar';
import ImagePreview from './components/ImagePreview';
import axios from 'axios';

function App() {
  const [files, setFiles] = useState([]);
  const [outputFormat, setOutputFormat] = useState('jpg');
  const [quality, setQuality] = useState(90);
  const [isConverting, setIsConverting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [convertedImages, setConvertedImages] = useState([]);
  const [error, setError] = useState(null);

  const handleFilesSelected = useCallback((selectedFiles) => {
    setFiles(selectedFiles);
    setConvertedImages([]);
    setError(null);
  }, []);

  const handleConvert = async () => {
    if (files.length === 0) {
      setError('Please select at least one image');
      return;
    }

    setIsConverting(true);
    setProgress(0);
    setError(null);
    setConvertedImages([]);

    try {
      const formData = new FormData();
      files.forEach(file => {
        formData.append('images', file);
      });
      formData.append('format', outputFormat);
      formData.append('quality', quality.toString());

      // Simulate progress for better UX
      const progressInterval = setInterval(() => {
        setProgress(prev => {
          if (prev >= 90) {
            clearInterval(progressInterval);
            return prev;
          }
          return prev + 10;
        });
      }, 200);

      const response = await axios.post('/api/convert', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      clearInterval(progressInterval);
      setProgress(100);

      // Backend always returns JSON with base64 data
      const images = response.data.images.map((img, index) => {
        if (img.error) {
          setError(`Error converting ${img.originalName}: ${img.error}`);
        }
        return {
          id: index,
          originalName: img.originalName,
          data: img.data,
          format: img.format,
          size: img.size,
          error: img.error
        };
      });
      setConvertedImages(images);
    } catch (err) {
      setError(err.response?.data?.error || 'Conversion failed. Please try again.');
      console.error('Conversion error:', err);
    } finally {
      setIsConverting(false);
      setTimeout(() => setProgress(0), 1000);
    }
  };

  const handleDownloadZip = async () => {
    if (files.length === 0) {
      setError('Please select at least one image');
      return;
    }

    setIsConverting(true);
    setProgress(0);
    setError(null);

    try {
      const formData = new FormData();
      files.forEach(file => {
        formData.append('images', file);
      });
      formData.append('format', outputFormat);
      formData.append('quality', quality.toString());

      const progressInterval = setInterval(() => {
        setProgress(prev => {
          if (prev >= 90) {
            clearInterval(progressInterval);
            return prev;
          }
          return prev + 10;
        });
      }, 200);

      const response = await axios.post('/api/convert/zip', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
        responseType: 'blob',
      });

      clearInterval(progressInterval);
      setProgress(100);

      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'converted-images.zip');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.response?.data?.error || 'ZIP download failed. Please try again.');
      console.error('ZIP download error:', err);
    } finally {
      setIsConverting(false);
      setTimeout(() => setProgress(0), 1000);
    }
  };

  const handleDownloadImage = (image) => {
    try {
      // Map format to correct MIME type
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

      if (image.url && image.blob) {
        // Single image - use the blob directly
        console.log(`Downloading ${image.originalName} as ${image.format} (${mimeType})`);
        const link = document.createElement('a');
        link.href = image.url;
        link.download = `${image.originalName.replace(/\.[^/.]+$/, '')}.${image.format}`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } else if (image.url) {
        // Fallback for URL without blob
        console.log(`Downloading ${image.originalName} from URL`);
        const link = document.createElement('a');
        link.href = image.url;
        link.download = `${image.originalName.replace(/\.[^/.]+$/, '')}.${image.format}`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } else if (image.data) {
        // Multiple images - convert base64 to blob
        console.log(`Converting base64 to blob for ${image.originalName} (${image.format})`);
        
        if (!image.data || image.data.length === 0) {
          console.error('Empty base64 data for', image.originalName);
          setError(`Cannot download ${image.originalName}: Invalid data`);
          return;
        }

        try {
          const byteCharacters = atob(image.data);
          const byteNumbers = new Array(byteCharacters.length);
          for (let i = 0; i < byteCharacters.length; i++) {
            byteNumbers[i] = byteCharacters.charCodeAt(i);
          }
          const byteArray = new Uint8Array(byteNumbers);
          
          // Validate byte array
          if (byteArray.length === 0) {
            throw new Error('Empty byte array after base64 decoding');
          }

          const blob = new Blob([byteArray], { type: mimeType });
          
          // Validate blob
          if (blob.size === 0) {
            throw new Error('Blob size is zero');
          }

          console.log(`Created blob: ${blob.size} bytes, type: ${mimeType}`);
          
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = `${image.originalName.replace(/\.[^/.]+$/, '')}.${image.format}`;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          
          // Clean up URL after a short delay
          setTimeout(() => URL.revokeObjectURL(url), 100);
        } catch (decodeError) {
          console.error('Error decoding base64:', decodeError);
          setError(`Failed to decode image data for ${image.originalName}`);
        }
      } else {
        console.error('No valid data source for download:', image);
        setError(`Cannot download ${image.originalName}: No data available`);
      }
    } catch (error) {
      console.error('Download error:', error);
      setError(`Download failed: ${error.message}`);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-indigo-50 to-purple-50">
      <div className="container mx-auto px-4 py-8 max-w-6xl">
        <header className="text-center mb-8">
          <h1 className="text-4xl md:text-5xl font-bold text-gray-800 mb-2">
            🖼️ Image Converter
          </h1>
          <p className="text-gray-600 text-lg">
            Convert any image format (including HEIC) to JPG, PNG, WebP, GIF, BMP, TIFF, or AVIF
          </p>
        </header>

        <div className="bg-white rounded-2xl shadow-xl p-6 md:p-8 mb-6">
          <ImageUploader 
            onFilesSelected={handleFilesSelected}
            files={files}
            disabled={isConverting}
          />

          {files.length > 0 && (
            <div className="mt-6 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <FormatSelector
                  value={outputFormat}
                  onChange={setOutputFormat}
                  disabled={isConverting}
                />
                <QualitySlider
                  value={quality}
                  onChange={setQuality}
                  disabled={isConverting}
                />
              </div>

              <div className="flex flex-col sm:flex-row gap-4">
                <ConvertButton
                  onClick={handleConvert}
                  disabled={isConverting}
                  text="Convert Images"
                />
                {files.length > 1 && (
                  <ConvertButton
                    onClick={handleDownloadZip}
                    disabled={isConverting}
                    text="Download as ZIP"
                    variant="secondary"
                  />
                )}
              </div>

              {isConverting && (
                <ProgressBar progress={progress} />
              )}

              {error && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg whitespace-pre-line">
                  {error}
                </div>
              )}
            </div>
          )}
        </div>

        {convertedImages.length > 0 && (
          <ImagePreview
            images={convertedImages}
            onDownload={handleDownloadImage}
          />
        )}
      </div>

      <footer className="text-center text-gray-500 text-sm mt-8 pb-4">
        <p>Powered by Sharp • Supports HEIC, WebP, PNG, JPG, GIF, BMP, TIFF, AVIF & more</p>
        <p className="mt-2">© {new Date().getFullYear()} abhayvirus. All rights reserved.</p>
      </footer>
    </div>
  );
}

export default App;

