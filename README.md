# 🖼️ Image Converter - Full Stack Application

A complete full-stack image converter website that allows users to convert any image format (HEIC, WebP, PNG, JPG, GIF, BMP, TIFF, AVIF, etc.) to JPG, PNG, or WebP format.

## ✨ Features

- **Drag & Drop Upload**: Easy file upload with drag and drop support
- **Multiple File Support**: Convert multiple images at once
- **Format Selection**: Choose output format (JPG, PNG, WebP)
- **Quality Control**: Adjustable quality slider (0-100%)
- **Batch Conversion**: Convert multiple images simultaneously
- **Preview**: Preview converted images before download
- **Download Options**: Download individual images or as ZIP archive
- **Progress Tracking**: Real-time conversion progress bar
- **Responsive Design**: Works seamlessly on mobile and desktop
- **All Formats Supported**: HEIC, WebP, PNG, JPG, GIF, BMP, TIFF, AVIF, SVG, and more

## 🛠️ Tech Stack

### Frontend
- React 18
- Tailwind CSS
- Vite
- Axios

### Backend
- Node.js
- Express
- Multer (file upload)
- Sharp (image processing)
- Archiver (ZIP creation)

## 📦 Installation

### Prerequisites
- Node.js 18+ installed
- npm or yarn
- **For HEIC/HEIF support**: libheif library (see installation below)

### Development Setup

1. **Clone the repository**
   ```bash
   cd imageconverter
   ```

2. **Install HEIC/HEIF support (Required for HEIC conversion)**
   
   **macOS:**
   ```bash
   brew install libheif
   ```
   
   **Linux (Ubuntu/Debian):**
   ```bash
   sudo apt-get update
   sudo apt-get install libheif-dev
   ```
   
   **Linux (RHEL/CentOS):**
   ```bash
   sudo yum install libheif-devel
   ```
   
   **Note:** After installing libheif, you may need to rebuild Sharp:
   ```bash
   cd backend
   npm rebuild sharp
   ```

3. **Install backend dependencies**
   ```bash
   cd backend
   npm install
   ```

4. **Install frontend dependencies**
   ```bash
   cd ../frontend
   npm install
   ```

4. **Start the backend server** (in one terminal)
   ```bash
   cd backend
   npm run dev
   ```
   Backend will run on `http://localhost:5001`

5. **Start the frontend development server** (in another terminal)
   ```bash
   cd frontend
   npm run dev
   ```
   Frontend will run on `http://localhost:3000`

## 🐳 Docker Deployment

### Using Docker Compose (Recommended)

1. **Build and run with Docker Compose**
   ```bash
   docker-compose up --build
   ```

2. **Access the application**
   Open `http://localhost:5000` in your browser (or `http://localhost:5001` if running locally)

### Using Docker directly

1. **Build the Docker image**
   ```bash
   docker build -t imageconverter .
   ```

2. **Run the container**
   ```bash
   docker run -p 5000:5000 imageconverter
   ```

## 📁 Project Structure

```
imageconverter/
├── backend/
│   ├── server.js          # Express server with image conversion endpoints
│   ├── package.json       # Backend dependencies
│   └── uploads/           # Temporary upload directory (created automatically)
├── frontend/
│   ├── src/
│   │   ├── components/    # React components
│   │   │   ├── ImageUploader.jsx
│   │   │   ├── FormatSelector.jsx
│   │   │   ├── QualitySlider.jsx
│   │   │   ├── ConvertButton.jsx
│   │   │   ├── ProgressBar.jsx
│   │   │   └── ImagePreview.jsx
│   │   ├── App.jsx        # Main application component
│   │   ├── main.jsx       # React entry point
│   │   └── index.css      # Tailwind CSS imports
│   ├── index.html
│   ├── vite.config.js
│   ├── tailwind.config.js
│   └── package.json
├── Dockerfile             # Multi-stage Docker build
├── docker-compose.yml     # Docker Compose configuration
└── README.md

```

## 🚀 API Endpoints

### `POST /api/convert`
Convert images to specified format.

**Request:**
- `images`: Array of image files (multipart/form-data)
- `format`: Output format (`jpg`, `png`, `webp`)
- `quality`: Quality value (1-100)

**Response:**
- Single image: Returns image blob
- Multiple images: Returns JSON with base64 encoded images

### `POST /api/convert/zip`
Convert images and download as ZIP archive.

**Request:**
- Same as `/api/convert`

**Response:**
- ZIP file with all converted images

### `GET /api/health`
Health check endpoint.

**Response:**
```json
{
  "status": "ok",
  "message": "Image Converter API is running"
}
```

## 🎨 Usage

1. **Upload Images**: Drag and drop images or click to browse
2. **Select Format**: Choose output format (JPG, PNG, or WebP)
3. **Adjust Quality**: Use the slider to set quality (1-100%)
4. **Convert**: Click "Convert Images" button
5. **Preview**: View converted images
6. **Download**: Download individual images or as ZIP (for multiple images)

## 🔧 Configuration

### Environment Variables

- `PORT`: Server port (default: 5001, changed from 5000 to avoid macOS AirPlay conflict)
- `NODE_ENV`: Environment mode (`development` or `production`)

### File Size Limits

- Maximum file size: 100MB per image
- Maximum files per request: 50 images

## 📝 Notes

- Images are processed in memory (no disk storage for security)
- Sharp library supports all major image formats
- **HEIC/HEIF support requires libheif to be installed** (see Prerequisites section)
- The application is production-ready with Docker support
- Frontend is automatically served by backend in production mode

## ⚠️ Troubleshooting

### HEIC/HEIF Conversion Errors

If you encounter errors like "No decoding plugin installed for this compression format" when converting HEIC files:

1. **Install libheif** (see Prerequisites section above)
2. **Rebuild Sharp** after installing libheif:
   ```bash
   cd backend
   npm rebuild sharp
   ```
3. **Restart the server** after installation

### Port Already in Use

If you see "Port 5001 is already in use":
- Kill the process: `lsof -ti:5001 | xargs kill -9`
- Or use a different port: `PORT=5002 npm run dev`

## 🤝 Contributing

Feel free to submit issues and enhancement requests!

## 📄 License

MIT License

