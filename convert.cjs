#!/usr/bin/env node
/**
 * convert-lf-to-crlf.js
 * 将 Rust 项目中常见文件的 LF 换行符转换为 CRLF。
 *
 * 用法:
 *   node convert-lf-to-crlf.js [目录] [--dry-run] [--verbose]
 *
 * 示例:
 *   node convert-lf-to-crlf.js ./my-rust-project
 *   node convert-lf-to-crlf.js . --dry-run
 */

const fs = require('fs');
const path = require('path');

// 需要处理的文件扩展名（精确匹配）
const EXTENSIONS = new Set([
  '.rs',
  '.toml',
  '.lock',   // Cargo.lock
  '.md',
  '.txt',
  '.json',
  '.yaml',
  '.yml',
  '.sh',
  '.bat',
  '.ps1',
  '.gitignore',
  '.gitattributes',
  '.editorconfig',
  '.ftl',
  '.glsl',
  '.pbxproj',
  '.plist',
  '.py',
  '.storyboard',
]);

// 需要处理的文件扩展名前缀（通配匹配，用于 .xc* 系列）
// 覆盖 .xcconfig / .xcscheme / .xcworkspace / .xcsettings / .xcodeproj 等
const EXTENSION_PREFIXES = [
  '.xc',
];

// 无扩展名但常见的文件
const SPECIAL_FILES = new Set([
  'Cargo.lock',
  '.gitignore',
  '.gitattributes',
  '.editorconfig',
  'rust-toolchain',
  'rust-toolchain.toml',
  'Makefile',
  'ffmpeg-version',
  'LICENSE',
]);

// 跳过的目录
const SKIP_DIRS = new Set([
  'node_modules',
  'target',
  '.git',
  '.idea',
  '.vscode',
  'dist',
  'build',
]);

// 需要跳过的文件后缀（二进制/压缩包等）
const SKIP_EXTS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.ico', '.svg',
  '.pdf', '.zip', '.gz', '.tar', '.7z',
  '.exe', '.dll', '.so', '.dylib', '.rlib', '.rmeta',
  '.woff', '.woff2', '.ttf', '.eot',
]);

const args = process.argv.slice(2);
const opts = {
  dryRun: args.includes('--dry-run'),
  verbose: args.includes('--verbose'),
};
const rootArg = args.find((a) => !a.startsWith('--')) || '.';
const root = path.resolve(rootArg);

if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  console.error(`❌ 目录不存在: ${root}`);
  process.exit(1);
}

let total = 0;
let converted = 0;
let skipped = 0;

function shouldProcess(filePath) {
  const base = path.basename(filePath);
  const ext = path.extname(filePath).toLowerCase();

  if (SKIP_EXTS.has(ext)) return false;
  if (SPECIAL_FILES.has(base)) return true;
  if (EXTENSIONS.has(ext)) return true;
  // .xc* 系列：xcconfig / xcscheme / xcworkspace / xcsettings / xcodeproj / xcuserstate ...
  if (EXTENSION_PREFIXES.some((p) => ext.startsWith(p))) return true;

  return false;
}

/**
 * 把内容中的 LF 转成 CRLF。
 * 先归一化（把已有 CRLF 变成 LF），再统一转 CRLF，避免出现 CRCRLF。
 */
function lfToCrlf(content) {
  return content.replace(/\r\n/g, '\n').replace(/\n/g, '\r\n');
}

function processFile(filePath) {
  if (!shouldProcess(filePath)) return;

  total++;
  let buffer;
  try {
    buffer = fs.readFileSync(filePath);
  } catch (e) {
    console.warn(`⚠️  读取失败: ${filePath} (${e.message})`);
    skipped++;
    return;
  }

  // 简单二进制检测：如果包含 null 字节，跳过
  if (buffer.includes(0)) {
    if (opts.verbose) console.log(`⏭  跳过二进制: ${filePath}`);
    skipped++;
    return;
  }

  const original = buffer.toString('utf8');
  const convertedContent = lfToCrlf(original);

  if (convertedContent === original) {
    if (opts.verbose) console.log(`✓ 已是 CRLF: ${path.relative(root, filePath)}`);
    skipped++;
    return;
  }

  const rel = path.relative(root, filePath);
  if (opts.dryRun) {
    console.log(`🔍 [dry-run] 将转换: ${rel}`);
  } else {
    try {
      fs.writeFileSync(filePath, convertedContent, 'utf8');
      console.log(`✅ 已转换: ${rel}`);
    } catch (e) {
      console.warn(`⚠️  写入失败: ${rel} (${e.message})`);
      skipped++;
      return;
    }
  }
  converted++;
}

function walk(dir) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch (e) {
    console.warn(`⚠️  无法读取目录: ${dir} (${e.message})`);
    return;
  }

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      walk(fullPath);
    } else if (entry.isFile()) {
      processFile(fullPath);
    }
  }
}

console.log(`📁 扫描目录: ${root}`);
if (opts.dryRun) console.log('🔍 运行模式: dry-run（不写入文件）\n');

walk(root);

console.log('\n──────── 汇总 ────────');
console.log(`扫描到的目标文件: ${total}`);
console.log(`已转换: ${converted}`);
console.log(`跳过/无需转换: ${skipped}`);
if (opts.dryRun) console.log('（dry-run 模式，未实际写入）');