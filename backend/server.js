import express from 'express';
import multer from 'multer';
import sharp from 'sharp';
import cors from 'cors';
import archiver from 'archiver';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import fs from 'fs/promises';
import { pool, testConnection, initializeDatabase } from './config/database.js';

const __filename = fileURLToPath(
    import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5001;

// Middleware
app.use(cors());
app.use(express.json());

// Serve static files from frontend build (for production)
app.use(express.static(join(__dirname, 'public')));

// Create uploads and outputs directories
const uploadsDir = join(__dirname, 'uploads');
const outputsDir = join(__dirname, 'outputs');

// Ensure directories exist
await fs.mkdir(uploadsDir, { recursive: true });
await fs.mkdir(outputsDir, { recursive: true });

// Initialize MySQL database
console.log('🔌 Connecting to MySQL database...');
await initializeDatabase();
await testConnection();

// Check HEIC/HEIF support at startup
console.log('🔍 Checking HEIC/HEIF support...');
try {
    const heifFormat = sharp.format.heif;
    const heifVersion = sharp.versions.heif;

    if (heifFormat && heifFormat.input && heifVersion) {
        console.log(`✅ HEIC/HEIF support: Available`);
        console.log(`   HEIF version: ${heifVersion}`);
        console.log(`   Input support: ${heifFormat.input ? 'Yes' : 'No'}`);
        console.log(`   Output support: ${heifFormat.output ? 'Yes' : 'No'}`);
    } else {
        console.warn('⚠️  HEIC/HEIF support: Not available');
        console.warn('   This may cause HEIC conversion errors.');
        console.warn('   To fix:');
        console.warn('   1. Install libheif: brew install libheif');
        console.warn('   2. Rebuild Sharp: npm rebuild sharp');
        console.warn('   3. Restart the server');
    }
} catch (error) {
    console.warn('⚠️  Could not check HEIC support:', error.message);
}

// Configure multer for memory storage
const storage = multer.memoryStorage();
const upload = multer({
    storage: storage,
    limits: {
        fileSize: 100 * 1024 * 1024 // 100MB limit
    },
    fileFilter: (req, file, cb) => {
        // Accept all image formats
        const allowedMimes = [
            'image/jpeg', 'image/jpg', 'image/png', 'image/gif',
            'image/webp', 'image/bmp', 'image/tiff', 'image/avif',
            'image/heic', 'image/heif', 'image/svg+xml'
        ];

        if (allowedMimes.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error('Invalid file type. Only images are allowed.'));
        }
    }
});

// Health check endpoint
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', message: 'Image Converter API is running' });
});

// HEIC support diagnostic endpoint
app.get('/api/heic-support', (req, res) => {
    try {
        const heifFormat = sharp.format.heif;
        const heifVersion = sharp.versions.heif;
        const hasInputSupport = heifFormat && heifFormat.input;
        const hasOutputSupport = heifFormat && heifFormat.output;

        res.json({
            supported: hasInputSupport && !!heifVersion,
            version: heifVersion || null,
            inputSupport: hasInputSupport,
            outputSupport: hasOutputSupport,
            message: hasInputSupport && heifVersion ?
                `HEIC support is available (libheif ${heifVersion})` : 'HEIC support is NOT available. Install libheif and rebuild Sharp.'
        });
    } catch (error) {
        res.json({
            supported: false,
            error: error.message,
            message: 'Error checking HEIC support'
        });
    }
});

// Convert single image
app.post('/api/convert', upload.array('images', 50), async(req, res) => {
    try {
        if (!req.files || req.files.length === 0) {
            return res.status(400).json({ error: 'No images provided' });
        }

        // Check if any HEIC files are being processed
        const hasHeicFiles = req.files.some(file =>
            file.mimetype === 'image/heic' ||
            file.mimetype === 'image/heif' ||
            file.originalname.toLowerCase().endsWith('.heic') ||
            file.originalname.toLowerCase().endsWith('.heif')
        );

        if (hasHeicFiles) {
            const heifFormat = sharp.format.heif;
            const heifVersion = sharp.versions.heif;
            const heifSupport = heifFormat && heifFormat.input && heifVersion;
            if (!heifSupport) {
                console.warn('⚠️  HEIC files detected but HEIC support is not available');
                console.warn('   Check server startup logs for HEIC support status');
            }
        }

        const { format = 'jpg', quality = 90 } = req.body;
        const outputFormat = format.toLowerCase();
        const qualityValue = parseInt(quality);

        // Validate format
        const validFormats = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'tiff', 'avif'];
        if (!validFormats.includes(outputFormat)) {
            return res.status(400).json({ error: 'Invalid output format' });
        }

        const convertedImages = [];

        for (const file of req.files) {
            try {
                console.log(`Processing file: ${file.originalname}, size: ${file.buffer.length} bytes, output format: ${outputFormat}`);

                // Validate file buffer
                if (!file.buffer || file.buffer.length === 0) {
                    throw new Error('Invalid file buffer');
                }

                // Check buffer header to verify it's a valid image
                const bufferHeader = file.buffer.slice(0, 12).toString('hex');
                const firstBytes = file.buffer.slice(0, 4);
                console.log(`File buffer header (first 12 bytes): ${bufferHeader}`);
                console.log(`File MIME type: ${file.mimetype}`);
                console.log(`First 4 bytes (decimal): ${Array.from(firstBytes).join(', ')}`);

                // Verify it's a valid image format by checking magic numbers
                const isValidImage =
                    // JPEG: FF D8 FF
                    (firstBytes[0] === 0xFF && firstBytes[1] === 0xD8) ||
                    // PNG: 89 50 4E 47
                    (firstBytes[0] === 0x89 && firstBytes[1] === 0x50 && firstBytes[2] === 0x4E && firstBytes[3] === 0x47) ||
                    // GIF: 47 49 46 38
                    (firstBytes[0] === 0x47 && firstBytes[1] === 0x49 && firstBytes[2] === 0x46 && firstBytes[3] === 0x38) ||
                    // WebP: RIFF...WEBP
                    (firstBytes[0] === 0x52 && firstBytes[1] === 0x49 && firstBytes[2] === 0x46 && firstBytes[3] === 0x46) ||
                    // BMP: 42 4D
                    (firstBytes[0] === 0x42 && firstBytes[1] === 0x4D) ||
                    // HEIC/HEIF: ftyp (usually starts at byte 4)
                    file.mimetype === 'image/heic' || file.mimetype === 'image/heif';

                const isHeicFile = file.mimetype === 'image/heic' || file.mimetype === 'image/heif' ||
                    file.originalname.toLowerCase().endsWith('.heic') ||
                    file.originalname.toLowerCase().endsWith('.heif');


                if (!isValidImage && !file.mimetype.includes('image/')) {
                    console.warn('File does not appear to be a valid image based on header bytes');
                }

                let image;
                try {
                    // Create Sharp instance - it will auto-detect format
                    // Use failOn: 'none' to prevent Sharp from throwing on format detection
                    image = sharp(file.buffer, {
                        failOn: 'none',
                        limitInputPixels: false // Allow large images
                    });
                } catch (sharpError) {
                    console.error('Sharp initialization error:', sharpError);
                    throw new Error(`Failed to initialize image processor: ${sharpError.message}`);
                }

                // Get image metadata to ensure image is valid
                let metadata;
                try {
                    metadata = await image.metadata();
                    console.log(`Image metadata: ${metadata.width}x${metadata.height}, format: ${metadata.format}, size: ${metadata.size} bytes`);

                    // If format is unknown, try to detect from buffer header
                    if (!metadata.format) {
                        const header = file.buffer.slice(0, 4);
                        if (header[0] === 0xFF && header[1] === 0xD8) {
                            console.log('Detected JPEG from header');
                        } else if (header[0] === 0x89 && header[1] === 0x50 && header[2] === 0x4E && header[3] === 0x47) {
                            console.log('Detected PNG from header');
                        } else {
                            console.warn('Unknown image format detected from header');
                        }
                    }
                } catch (metadataError) {
                    const originalErrorMessage = String(metadataError.message || '');
                    const errorMessage = originalErrorMessage.toLowerCase();
                    const errorCode = metadataError.code || '';
                    const isHeicFile = file.mimetype === 'image/heic' || file.mimetype === 'image/heif' ||
                        file.originalname.toLowerCase().endsWith('.heic') ||
                        file.originalname.toLowerCase().endsWith('.heif');

                    console.error('Metadata extraction error:', metadataError);
                    console.error('Error message:', originalErrorMessage);
                    console.error('Error code:', errorCode);
                    console.error('File type check: isHeicFile=', isHeicFile, ', mimetype=', file.mimetype, ', filename=', file.originalname);

                    // Check if Sharp actually supports HEIC at runtime
                    const heifFormat = sharp.format.heif;
                    const heifVersion = sharp.versions.heif;
                    const hasHeicSupport = heifFormat && heifFormat.input && heifVersion;

                    console.log('Runtime HEIC support check:', {
                        hasHeicSupport,
                        heifFormatExists: !!heifFormat,
                        heifVersion: heifVersion || null,
                        inputSupport: (heifFormat && heifFormat.input) || false
                    });

                    // Only show libheif error if:
                    // 1. It's a HEIC file AND
                    // 2. Sharp doesn't support HEIC OR
                    // 3. Error message explicitly mentions libheif/decoding plugin
                    const hasExplicitLibheifError = errorMessage.includes('decoding plugin') ||
                        errorMessage.includes('no decoding plugin') ||
                        (errorMessage.includes('heif') && errorMessage.includes('library')) ||
                        (errorMessage.includes('heif') && errorMessage.includes('decoder'));

                    if (isHeicFile) {
                        if (!hasHeicSupport) {
                            console.error('⚠️  HEIC file detected but Sharp does not have HEIC support');
                            throw new Error(`HEIC/HEIF conversion requires libheif library. Please install it:\n\nmacOS: brew install libheif\nLinux: sudo apt-get install libheif-dev (Ubuntu/Debian) or sudo yum install libheif-devel (RHEL/CentOS)\n\nAfter installation:\n1. Rebuild Sharp: npm rebuild sharp\n2. Restart the server: npm run dev`);
                        }

                        if (hasExplicitLibheifError) {
                            console.error('⚠️  HEIC file detected with explicit libheif error in message');
                            throw new Error(`HEIC/HEIF conversion requires libheif library. Please install it:\n\nmacOS: brew install libheif\nLinux: sudo apt-get install libheif-dev (Ubuntu/Debian) or sudo yum install libheif-devel (RHEL/CentOS)\n\nAfter installation:\n1. Rebuild Sharp: npm rebuild sharp\n2. Restart the server: npm run dev`);
                        }

                        // Sharp supports HEIC but conversion failed - likely file issue
                        console.warn('⚠️  HEIC file conversion failed despite Sharp having HEIC support');
                        console.warn(`   Actual error: ${originalErrorMessage}`);
                        throw new Error(`Failed to process HEIC file: ${originalErrorMessage}. The file may be corrupted or in an unsupported HEIC variant.`);
                    }

                    // Try to provide more helpful error message for non-HEIC files
                    if (errorMessage.includes('unsupported') || errorMessage.includes('input buffer')) {
                        throw new Error(`Unsupported image format. Please ensure the file is a valid image (PNG, JPG, WebP, etc.). The file may be corrupted.`);
                    }
                    throw new Error(`Failed to read image: ${originalErrorMessage}`);
                }

                if (!metadata || !metadata.width || !metadata.height) {
                    throw new Error('Invalid image format or corrupted image - unable to read image dimensions');
                }

                // Auto-rotate based on EXIF orientation data (important for HEIC/iPhone images)
                // Only rotate if there's orientation data
                if (metadata.orientation && metadata.orientation > 1) {
                    image = image.rotate();
                }

                // Convert based on format
                let convertedBuffer;
                const options = {
                    quality: qualityValue
                };

                if (outputFormat === 'jpg' || outputFormat === 'jpeg') {
                    convertedBuffer = await image
                        .jpeg(options)
                        .toBuffer();
                } else if (outputFormat === 'png') {
                    // PNG doesn't support quality, only compressionLevel
                    // Use adaptiveFiltering for better compression
                    convertedBuffer = await image
                        .png({
                            compressionLevel: 9,
                            adaptiveFiltering: true
                        })
                        .toBuffer();
                } else if (outputFormat === 'webp') {
                    convertedBuffer = await image
                        .webp(options)
                        .toBuffer();
                } else if (outputFormat === 'gif') {
                    convertedBuffer = await image
                        .gif()
                        .toBuffer();
                } else if (outputFormat === 'bmp') {
                    convertedBuffer = await image
                        .bmp()
                        .toBuffer();
                } else if (outputFormat === 'tiff') {
                    // TIFF: Use JPEG compression for quality control, LZW for lossless
                    // Quality only works with lossy compression types like 'jpeg'
                    const tiffOptions = qualityValue < 100 ? { compression: 'jpeg', quality: qualityValue } : { compression: 'lzw' };
                    console.log(`Converting to TIFF with options:`, tiffOptions);
                    convertedBuffer = await image
                        .tiff(tiffOptions)
                        .toBuffer();
                } else if (outputFormat === 'avif') {
                    convertedBuffer = await image
                        .avif(options)
                        .toBuffer();
                } else {
                    throw new Error(`Unsupported output format: ${outputFormat}`);
                }

                // Validate converted buffer
                if (!convertedBuffer || convertedBuffer.length === 0) {
                    throw new Error('Conversion produced empty buffer');
                }

                console.log(`Successfully converted ${file.originalname} to ${outputFormat}, output size: ${convertedBuffer.length} bytes`);

                // Save conversion record to database
                try {
                    const originalFormat = metadata.format || 'unknown';
                    const convertedFilename = file.originalname.replace(/\.[^/.]+$/, '') + '.' + outputFormat;

                    await pool.query(
                        `INSERT INTO conversions (original_filename, converted_filename, original_format, converted_format, file_size, quality) 
                         VALUES (?, ?, ?, ?, ?, ?)`, [
                            file.originalname,
                            convertedFilename,
                            originalFormat,
                            outputFormat,
                            convertedBuffer.length,
                            qualityValue
                        ]
                    );
                    console.log(`✅ Conversion record saved to database for ${file.originalname}`);
                } catch (dbError) {
                    console.error(`⚠️ Failed to save conversion record to database:`, dbError.message);
                    // Don't fail the conversion if database save fails
                }

                convertedImages.push({
                    originalName: file.originalname,
                    buffer: convertedBuffer,
                    format: outputFormat,
                    size: convertedBuffer.length
                });
            } catch (error) {
                console.error(`Error converting ${file.originalname} to ${outputFormat}:`, error);
                console.error('Error details:', {
                    message: error.message,
                    stack: error.stack,
                    format: outputFormat,
                    quality: qualityValue
                });

                // Format error message for better user experience
                let errorMessage = error.message || `Failed to convert to ${outputFormat}`;

                // Check if it's a HEIC/HEIF related error
                const isHeicFile = file.originalname.toLowerCase().endsWith('.heic') ||
                    file.originalname.toLowerCase().endsWith('.heif') ||
                    file.mimetype === 'image/heic' || file.mimetype === 'image/heif';

                if (isHeicFile && (errorMessage.includes('heif') || errorMessage.includes('decoding plugin') || errorMessage.includes('No decoding plugin'))) {
                    errorMessage = `HEIC/HEIF conversion requires libheif library. Please install it:\n\nmacOS: brew install libheif\nLinux: sudo apt-get install libheif-dev (Ubuntu/Debian) or sudo yum install libheif-devel (RHEL/CentOS)\n\nAfter installation, restart the server.`;
                }

                convertedImages.push({
                    originalName: file.originalname,
                    error: errorMessage
                });
            }
        }

        // Always return JSON with base64 data for consistency
        const responseData = {
            success: true,
            images: convertedImages.map(img => {
                // Ensure buffer is valid before converting to base64
                if (img.buffer && Buffer.isBuffer(img.buffer) && img.buffer.length > 0) {
                    const base64Data = img.buffer.toString('base64');
                    console.log(`Encoding ${img.originalName}: ${img.buffer.length} bytes -> ${base64Data.length} base64 chars`);
                    return {
                        originalName: img.originalName,
                        data: base64Data,
                        format: img.format,
                        size: img.size,
                        error: null
                    };
                } else {
                    console.error(`Invalid buffer for ${img.originalName}:`, {
                        hasBuffer: !!img.buffer,
                        isBuffer: Buffer.isBuffer(img.buffer),
                        length: img.buffer ? img.buffer.length : 0,
                        error: img.error
                    });
                    return {
                        originalName: img.originalName,
                        data: null,
                        format: img.format || outputFormat,
                        size: 0,
                        error: img.error || 'Invalid conversion result'
                    };
                }
            })
        };

        console.log(`Returning ${responseData.images.length} converted images`);
        res.json(responseData);
    } catch (error) {
        console.error('Conversion error:', error);
        console.error('Error stack:', error.stack);
        console.error('Error details:', {
            message: error.message,
            code: error.code,
            name: error.name
        });
        res.status(500).json({
            error: error.message || 'Internal server error',
            details: process.env.NODE_ENV === 'development' ? error.stack : undefined
        });
    }
});

// Batch convert and download as ZIP
app.post('/api/convert/zip', upload.array('images', 50), async(req, res) => {
    try {
        if (!req.files || req.files.length === 0) {
            return res.status(400).json({ error: 'No images provided' });
        }

        const { format = 'jpg', quality = 90 } = req.body;
        const outputFormat = format.toLowerCase();
        const qualityValue = parseInt(quality);

        // Validate format
        const validFormats = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'tiff', 'avif'];
        if (!validFormats.includes(outputFormat)) {
            return res.status(400).json({ error: 'Invalid output format' });
        }

        res.setHeader('Content-Type', 'application/zip');
        res.setHeader('Content-Disposition', 'attachment; filename="converted-images.zip"');

        const archive = archiver('zip', { zlib: { level: 9 } });
        archive.pipe(res);

        let processed = 0;
        const total = req.files.length;

        for (const file of req.files) {
            try {
                console.log(`[ZIP] Processing file: ${file.originalname}, size: ${file.buffer.length} bytes, output format: ${outputFormat}`);

                // Validate file buffer
                if (!file.buffer || file.buffer.length === 0) {
                    console.error(`Invalid buffer for ${file.originalname}`);
                    processed++;
                    continue;
                }

                // Check buffer header
                const firstBytes = file.buffer.slice(0, 4);
                console.log(`[ZIP] File buffer header (first 4 bytes): ${Array.from(firstBytes).map(b => '0x' + b.toString(16)).join(', ')}`);
                console.log(`[ZIP] File MIME type: ${file.mimetype}`);

                let image;
                try {
                    // Create Sharp instance with failOn: 'none' to handle format detection gracefully
                    image = sharp(file.buffer, {
                        failOn: 'none',
                        limitInputPixels: false
                    });
                } catch (sharpError) {
                    console.error(`[ZIP] Sharp initialization error for ${file.originalname}:`, sharpError);
                    processed++;
                    continue;
                }

                // Validate image metadata
                let metadata;
                try {
                    metadata = await image.metadata();
                    console.log(`[ZIP] Image metadata: ${metadata.width}x${metadata.height}, format: ${metadata.format}`);
                } catch (metadataError) {
                    console.error(`[ZIP] Metadata extraction error for ${file.originalname}:`, metadataError);
                    console.error(`[ZIP] Error message:`, metadataError.message);

                    // Check for HEIC/HEIF specific errors
                    const errorMessage = metadataError.message || '';
                    const isHeicFile = file.mimetype === 'image/heic' || file.mimetype === 'image/heif' ||
                        file.originalname.toLowerCase().endsWith('.heic') ||
                        file.originalname.toLowerCase().endsWith('.heif');

                    // Only catch actual libheif plugin errors
                    const isPluginError = errorMessage.includes('decoding plugin') ||
                        errorMessage.includes('No decoding plugin') ||
                        (errorMessage.includes('plugin') && errorMessage.includes('heif'));

                    if (isHeicFile && isPluginError) {
                        console.error(`[ZIP] ⚠️  HEIC file detected with libheif plugin error`);
                        console.error(`[ZIP] Install libheif: brew install libheif`);
                        console.error(`[ZIP] Then rebuild: npm rebuild sharp`);
                    }

                    processed++;
                    continue;
                }

                if (!metadata || !metadata.width || !metadata.height) {
                    console.error(`[ZIP] Invalid image metadata for ${file.originalname}`);
                    processed++;
                    continue;
                }

                // Auto-rotate based on EXIF orientation data (only if needed)
                if (metadata.orientation && metadata.orientation > 1) {
                    image = image.rotate();
                }

                const options = { quality: qualityValue };

                let convertedBuffer;
                if (outputFormat === 'jpg' || outputFormat === 'jpeg') {
                    convertedBuffer = await image.jpeg(options).toBuffer();
                } else if (outputFormat === 'png') {
                    // PNG doesn't support quality, only compressionLevel
                    // Use adaptiveFiltering for better compression
                    convertedBuffer = await image.png({
                        compressionLevel: 9,
                        adaptiveFiltering: true
                    }).toBuffer();
                } else if (outputFormat === 'webp') {
                    convertedBuffer = await image.webp(options).toBuffer();
                } else if (outputFormat === 'gif') {
                    convertedBuffer = await image.gif().toBuffer();
                } else if (outputFormat === 'bmp') {
                    convertedBuffer = await image.bmp().toBuffer();
                } else if (outputFormat === 'tiff') {
                    // TIFF: Use JPEG compression for quality control, LZW for lossless
                    // Quality only works with lossy compression types like 'jpeg'
                    const tiffOptions = qualityValue < 100 ? { compression: 'jpeg', quality: qualityValue } : { compression: 'lzw' };
                    convertedBuffer = await image.tiff(tiffOptions).toBuffer();
                } else if (outputFormat === 'avif') {
                    convertedBuffer = await image.avif(options).toBuffer();
                } else {
                    console.error(`Unsupported format ${outputFormat} for ${file.originalname}`);
                    processed++;
                    continue;
                }

                // Validate converted buffer
                if (!convertedBuffer || convertedBuffer.length === 0) {
                    console.error(`Empty buffer for ${file.originalname}`);
                    processed++;
                    continue;
                }

                console.log(`[ZIP] Successfully converted ${file.originalname} to ${outputFormat}, output size: ${convertedBuffer.length} bytes`);

                // Save conversion record to database
                try {
                    const originalFormat = metadata.format || 'unknown';
                    const convertedFilename = file.originalname.replace(/\.[^/.]+$/, '') + '.' + outputFormat;

                    await pool.query(
                        `INSERT INTO conversions (original_filename, converted_filename, original_format, converted_format, file_size, quality) 
                         VALUES (?, ?, ?, ?, ?, ?)`, [
                            file.originalname,
                            convertedFilename,
                            originalFormat,
                            outputFormat,
                            convertedBuffer.length,
                            qualityValue
                        ]
                    );
                } catch (dbError) {
                    console.error(`⚠️ [ZIP] Failed to save conversion record:`, dbError.message);
                }

                const originalName = file.originalname.replace(/\.[^/.]+$/, '');
                archive.append(convertedBuffer, { name: `${originalName}.${outputFormat}` });

                processed++;
            } catch (error) {
                console.error(`Error converting ${file.originalname}:`, error);
                processed++;
            }
        }

        archive.finalize();
    } catch (error) {
        console.error('ZIP conversion error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Get conversion history
app.get('/api/conversions', async(req, res) => {
    try {
        const { limit = 50, offset = 0 } = req.query;
        const [rows] = await pool.query(
            `SELECT * FROM conversions 
             ORDER BY created_at DESC 
             LIMIT ? OFFSET ?`, [parseInt(limit), parseInt(offset)]
        );

        const [countRows] = await pool.query(`SELECT COUNT(*) as total FROM conversions`);
        const total = countRows[0].total;

        res.json({
            success: true,
            conversions: rows,
            total: total,
            limit: parseInt(limit),
            offset: parseInt(offset)
        });
    } catch (error) {
        console.error('Error fetching conversions:', error);
        res.status(500).json({ error: error.message });
    }
});

// Get conversion statistics
app.get('/api/stats', async(req, res) => {
    try {
        const [totalRows] = await pool.query(`SELECT COUNT(*) as total FROM conversions`);
        const [formatRows] = await pool.query(
            `SELECT converted_format, COUNT(*) as count 
             FROM conversions 
             GROUP BY converted_format 
             ORDER BY count DESC`
        );
        const [recentRows] = await pool.query(
            `SELECT COUNT(*) as count 
             FROM conversions 
             WHERE created_at >= DATE_SUB(NOW(), INTERVAL 24 HOUR)`
        );

        res.json({
            success: true,
            stats: {
                total: totalRows[0].total,
                last24Hours: recentRows[0].count,
                byFormat: formatRows
            }
        });
    } catch (error) {
        console.error('Error fetching stats:', error);
        res.status(500).json({ error: error.message });
    }
});

// Cleanup endpoint (optional)
app.post('/api/cleanup', async(req, res) => {
    try {
        const files = await fs.readdir(uploadsDir);
        const outputFiles = await fs.readdir(outputsDir);

        for (const file of files) {
            await fs.unlink(join(uploadsDir, file));
        }
        for (const file of outputFiles) {
            await fs.unlink(join(outputsDir, file));
        }

        res.json({ message: 'Cleanup completed' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Serve React app for all non-API routes (SPA routing)
app.get('*', (req, res) => {
    if (!req.path.startsWith('/api')) {
        res.sendFile(join(__dirname, 'public', 'index.html'));
    }
});

app.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);

    // Final verification of HEIC support
    const heifSupport = sharp.format.heif;
    if (heifSupport && heifSupport.input) {
        console.log(`✅ HEIC conversion ready - libheif version: ${sharp.versions.heif || 'unknown'}`);
    } else {
        console.warn(`⚠️  HEIC conversion may fail - libheif not detected`);
        console.warn(`   Run: npm rebuild sharp && npm run dev`);
    }
}).on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
        console.error(`❌ Port ${PORT} is already in use.`);
        console.log(`💡 Try one of these solutions:`);
        console.log(`   1. Kill the process using port ${PORT}: lsof -ti:${PORT} | xargs kill -9`);
        console.log(`   2. Use a different port: PORT=5001 npm run dev`);
        process.exit(1);
    } else {
        console.error('❌ Server error:', err);
        process.exit(1);
    }
});