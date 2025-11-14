const { createServer } = require('https');
const { parse } = require('url');
const next = require('next');
const fs = require('fs');
const path = require('path');

const dev = process.env.NODE_ENV !== 'production';
const hostname = '0.0.0.0'; // Listen on all interfaces
const port = process.env.PORT || 3001; // Use 3001 for HTTPS

// Initialize Next.js app
const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

// Function to generate self-signed certificates
function generateCertificates() {
  const certDir = path.join(__dirname, 'certs');
  const keyPath = path.join(certDir, 'key.pem');
  const certPath = path.join(certDir, 'cert.pem');

  // Check if certificates already exist
  if (fs.existsSync(keyPath) && fs.existsSync(certPath)) {
    console.log('📜 Using existing certificates');
    return {
      key: fs.readFileSync(keyPath),
      cert: fs.readFileSync(certPath),
    };
  }

  // Create certs directory if it doesn't exist
  if (!fs.existsSync(certDir)) {
    fs.mkdirSync(certDir, { recursive: true });
  }

  // Generate self-signed certificate
  const { execSync } = require('child_process');
  
  console.log('🔐 Generating self-signed certificates...');
  
  try {
    execSync(`openssl req -x509 -newkey rsa:4096 -keyout "${keyPath}" -out "${certPath}" -days 365 -nodes -subj "/C=US/ST=State/L=City/O=Organization/CN=localhost"`, {
      stdio: 'inherit'
    });
    
    console.log('✅ Certificates generated successfully');
    
    return {
      key: fs.readFileSync(keyPath),
      cert: fs.readFileSync(certPath),
    };
  } catch (error) {
    console.error('❌ Failed to generate certificates:', error.message);
    console.log('📝 Please install OpenSSL or generate certificates manually');
    process.exit(1);
  }
}

app.prepare().then(() => {
  const httpsOptions = generateCertificates();

  createServer(httpsOptions, async (req, res) => {
    try {
      const parsedUrl = parse(req.url, true);
      await handle(req, res, parsedUrl);
    } catch (err) {
      console.error('Error occurred handling', req.url, err);
      res.statusCode = 500;
      res.end('internal server error');
    }
  })
    .once('error', (err) => {
      console.error(err);
      process.exit(1);
    })
    .listen(port, () => {
      console.log('');
      console.log('🚀 HTTPS Server ready!');
      console.log('');
      console.log('📱 Local access:     https://localhost:' + port);
      console.log('🌐 Network access:   https://[YOUR_IP]:' + port);
      console.log('');
      console.log('⚠️  Browser will show security warning for self-signed certificate');
      console.log('   Click "Advanced" → "Proceed to localhost (unsafe)" to continue');
      console.log('');
      console.log('🔧 To get your IP address:');
      console.log('   Windows: ipconfig');
      console.log('   Mac/Linux: ifconfig');
      console.log('');
    });
});