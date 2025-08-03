// scripts/setup.js

const fs = require('fs');
const path = require('path');
const https = require('https');
// import fs from "fs";
// import path from "path";
// import https from "https";

const MODELS_DIR = path.join(__dirname, '../public/models');
const WORKERS_DIR = path.join(__dirname, '../public/workers');

// Model URLs - these would be actual URLs in a real implementation
const MODELS = {
  'whisper-base.wasm': {
    url: 'https://example.com/whisper-base.wasm', // Replace with actual URL
    size: '39MB',
    description: 'Whisper base model compiled to WebAssembly'
  },
  'whisper-base.bin': {
    url: 'https://example.com/whisper-base.bin', // Replace with actual URL
    size: '142MB',
    description: 'Whisper base model weights'
  },
  'tts-model.wasm': {
    url: 'https://example.com/tts-model.wasm', // Replace with actual URL
    size: '25MB',
    description: 'TTS model compiled to WebAssembly'
  },
  'tts-voices.bin': {
    url: 'https://example.com/tts-voices.bin', // Replace with actual URL
    size: '45MB',
    description: 'TTS voice model weights'
  }
};

async function downloadFile(url, filepath, filename) {
  return new Promise((resolve, reject) => {
    console.log(`📥 Downloading ${filename}...`);
    
    const file = fs.createWriteStream(filepath);
    
    https.get(url, (response) => {
      if (response.statusCode !== 200) {
        reject(new Error(`Failed to download ${filename}: ${response.statusCode}`));
        return;
      }

      const totalSize = parseInt(response.headers['content-length'], 10);
      let downloadedSize = 0;

      response.on('data', (chunk) => {
        downloadedSize += chunk.length;
        const progress = ((downloadedSize / totalSize) * 100).toFixed(1);
        process.stdout.write(`\r📥 Downloading ${filename}... ${progress}%`);
      });

      response.pipe(file);

      file.on('finish', () => {
        file.close();
        console.log(`\n✅ Downloaded ${filename}`);
        resolve();
      });

      file.on('error', (err) => {
        fs.unlink(filepath, () => {}); // Delete partial file
        reject(err);
      });
    }).on('error', (err) => {
      reject(err);
    });
  });
}

async function createPlaceholderFile(filepath, filename, size) {
  console.log(`📝 Creating placeholder for ${filename} (${size})`);
  
  const content = `// Placeholder for ${filename}
// This is a mock file for development purposes
// In a real implementation, this would be the actual ${filename} file
// Size: ${size}
// Generated: ${new Date().toISOString()}

export default null;
`;
  
  fs.writeFileSync(filepath, content);
  console.log(`✅ Created placeholder ${filename}`);
}

async function setupModels() {
  console.log('🚀 Setting up Voice Assistant models...\n');

  // Create models directory if it doesn't exist
  if (!fs.existsSync(MODELS_DIR)) {
    fs.mkdirSync(MODELS_DIR, { recursive: true });
    console.log('📁 Created models directory');
  }

  // Create workers directory if it doesn't exist
  if (!fs.existsSync(WORKERS_DIR)) {
    fs.mkdirSync(WORKERS_DIR, { recursive: true });
    console.log('📁 Created workers directory');
  }

  // Check if we're in development mode
  const isDevelopment = process.env.NODE_ENV !== 'production';

  for (const [filename, info] of Object.entries(MODELS)) {
    const filepath = path.join(MODELS_DIR, filename);
    
    // Skip if file already exists
    if (fs.existsSync(filepath)) {
      console.log(`⏭️  ${filename} already exists, skipping`);
      continue;
    }

    if (isDevelopment) {
      // In development, create placeholder files
      await createPlaceholderFile(filepath, filename, info.size);
    } else {
      // In production, attempt to download real models
      try {
        await downloadFile(info.url, filepath, filename);
      } catch (error) {
        console.warn(`⚠️  Failed to download ${filename}, creating placeholder:`, error.message);
        await createPlaceholderFile(filepath, filename, info.size);
      }
    }
  }

  console.log('\n✨ Model setup completed!');
  
  if (isDevelopment) {
    console.log('\n📝 Development Mode Notes:');
    console.log('- Placeholder files created for development');
    console.log('- For production, update model URLs in scripts/setup.js');
    console.log('- Real Whisper models: https://github.com/ggerganov/whisper.cpp');
    console.log('- Real TTS models: https://github.com/coqui-ai/TTS');
  }
}

async function setupIcons() {
  console.log('\n🎨 Setting up app icons...');
  
  const iconsDir = path.join(__dirname, '../public/icons');
  
  if (!fs.existsSync(iconsDir)) {
    fs.mkdirSync(iconsDir, { recursive: true });
  }

  // Create simple SVG icon as placeholder
  const iconSizes = [72, 96, 128, 144, 152, 192, 384, 512];
  
  for (const size of iconSizes) {
    const iconPath = path.join(iconsDir, `icon-${size}x${size}.png`);
    
    if (!fs.existsSync(iconPath)) {
      // Create a simple SVG icon (you should replace with actual PNG icons)
      const svgIcon = `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
  <rect width="${size}" height="${size}" fill="#1f2937"/>
  <circle cx="${size/2}" cy="${size/2}" r="${size/3}" fill="#3b82f6"/>
  <path d="M${size*0.4} ${size*0.5} L${size*0.6} ${size*0.5}" stroke="white" stroke-width="3" stroke-linecap="round"/>
  <path d="M${size*0.5} ${size*0.4} L${size*0.5} ${size*0.6}" stroke="white" stroke-width="3" stroke-linecap="round"/>
</svg>`;
      
      // For now, just create a text file with SVG content
      // In a real setup, you'd convert SVG to PNG
      fs.writeFileSync(iconPath.replace('.png', '.svg'), svgIcon);
    }
  }
  
  console.log('✅ Icon placeholders created');
  console.log('📝 Note: Replace SVG placeholders with actual PNG icons');
}

async function main() {
  try {
    await setupModels();
    await setupIcons();
    
    console.log('\n🎉 Setup completed successfully!');
    console.log('\nNext steps:');
    console.log('1. Run: npm run dev');
    console.log('2. Open: http://localhost:3000');
    console.log('3. Test offline functionality');
    console.log('4. Add OpenAI API key for full functionality');
    
  } catch (error) {
    console.error('❌ Setup failed:', error);
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

module.exports = { setupModels, setupIcons };