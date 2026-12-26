#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import opentype from 'opentype.js';
import sharp from 'sharp';

const repoRoot = process.cwd();

const assetsDir = process.env.ASSETS_DIR
  ? path.resolve(process.env.ASSETS_DIR)
  : path.join(repoRoot, '.github/assets');

const outDir = process.env.OUT_DIR
  ? path.resolve(process.env.OUT_DIR)
  : assetsDir;

function resolveTemplate(baseName) {
  const pngPath = path.join(assetsDir, `templates/${baseName}.png`);
  const jpgPath = path.join(assetsDir, `templates/${baseName}.jpg`);
  // Prefer .png if available, fallback to .jpg
  return fs.existsSync(pngPath) ? pngPath : jpgPath;
}

const bannerConfigs = [
  {
    name: 'README Light',
    inputPath: resolveTemplate('readme-banner_light'),
    outputPath: path.join(outDir, 'readme-banner_light.png'),
    textColor: '#163666',
    subtitleColor: '#163666',
    titleX: 72,
    bottomAnchorY: 365,
    maxTextWidth: 880,
    maxLines: 2,
    titleFontSize: 76,
    subtitleFontSize: 20,
    lineHeight: 74,
  },
  {
    name: 'README Dark',
    inputPath: resolveTemplate('readme-banner_dark'),
    outputPath: path.join(outDir, 'readme-banner_dark.png'),
    textColor: '#FAFAFA',
    subtitleColor: '#FAFAFA',
    titleX: 72,
    bottomAnchorY: 365,
    maxTextWidth: 880,
    maxLines: 2,
    titleFontSize: 76,
    subtitleFontSize: 20,
    lineHeight: 74,
  },
  {
    name: 'Social Light',
    inputPath: resolveTemplate('social-banner_light'),
    outputPath: path.join(outDir, 'social-banner_light.png'),
    textColor: '#163666',
    subtitleColor: '#163666',
    titleX: 108,
    bottomAnchorY: 455,
    maxTextWidth: 590,
    maxLines: 2,
    titleFontSize: 72,
    subtitleFontSize: 20,
    lineHeight: 70,
  },
  {
    name: 'Social Dark',
    inputPath: resolveTemplate('social-banner_dark'),
    outputPath: path.join(outDir, 'social-banner_dark.png'),
    textColor: '#FAFAFA',
    subtitleColor: '#FAFAFA',
    titleX: 108,
    bottomAnchorY: 455,
    maxTextWidth: 590,
    maxLines: 2,
    titleFontSize: 72,
    subtitleFontSize: 20,
    lineHeight: 70,
  },
];

function getRepoSlug() {
  const explicitRepoName = process.env.REPO_NAME?.trim();
  if (explicitRepoName) return explicitRepoName;

  const githubRepository = process.env.GITHUB_REPOSITORY?.trim();
  if (githubRepository) {
    const parts = githubRepository.split('/');
    return parts[parts.length - 1];
  }

  return path.basename(repoRoot);
}

function formatRepoTitle(repoSlug) {
  const spaced = repoSlug
    .trim()
    .replace(/typescript/gi, ' TYPESCRIPT ')
    .replace(/javascript/gi, ' JAVASCRIPT ')
    .replace(/github/gi, ' GITHUB ')
    .replace(/webflow/gi, ' WEBFLOW ')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[._-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return (spaced || repoSlug).toUpperCase();
}

function measureWidth(font, text, fontSize) {
  return font.getAdvanceWidth(text, fontSize);
}

function layoutTitle(font, title, baseFontSize, baseLineHeight, maxWidthPx, maxLines) {
  const words = title.split(/\s+/).filter(Boolean);

  for (let fontSize = baseFontSize; fontSize >= 44; fontSize -= 4) {
    const lines = [];
    let current = '';

    for (const word of words) {
      const next = current ? `${current} ${word}` : word;
      if (!current || measureWidth(font, next, fontSize) <= maxWidthPx) {
        current = next;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);

    const allFitWidth = lines.every((line) => measureWidth(font, line, fontSize) <= maxWidthPx);
    if (lines.length <= maxLines && allFitWidth) {
      const scale = fontSize / baseFontSize;
      return {
        lines,
        fontSize,
        lineHeight: Math.round(baseLineHeight * scale),
      };
    }
  }

  const mid = Math.ceil(words.length / 2);
  return {
    lines: [words.slice(0, mid).join(' '), words.slice(mid).join(' ')].filter(Boolean),
    fontSize: 44,
    lineHeight: 44,
  };
}

function buildSvgOverlay({
  font,
  title,
  subtitle,
  textColor,
  subtitleColor,
  width,
  height,
  titleX,
  bottomAnchorY,
  maxTextWidth,
  maxLines,
  titleFontSize,
  subtitleFontSize,
  lineHeight,
}) {
  const layout = layoutTitle(font, title, titleFontSize, lineHeight, maxTextWidth, maxLines);
  const subtitleGap = subtitle ? 36 : 0;
  const lastTitleLineY = bottomAnchorY - subtitleGap;
  const firstTitleLineY = lastTitleLineY - (layout.lines.length - 1) * layout.lineHeight;

  const titleSvg = layout.lines
    .map((line, index) => {
      const y = firstTitleLineY + index * layout.lineHeight;
      const d = font.getPath(line, titleX, y, layout.fontSize).toPathData(2);
      return `<path d="${d}" fill="${textColor}" />`;
    })
    .join('\n');

  const subtitleSvg = subtitle
    ? `<path d="${font.getPath(subtitle, titleX, bottomAnchorY, subtitleFontSize, { letterSpacing: 0.08 }).toPathData(2)}" fill="${subtitleColor}" />`
    : '';

  const svg = `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
    ${titleSvg}
    ${subtitleSvg}
  </svg>`;

  return Buffer.from(svg);
}

async function generateBanner(config, { font, title, subtitle }) {
  fs.mkdirSync(path.dirname(config.outputPath), { recursive: true });

  const image = sharp(config.inputPath);
  const metadata = await image.metadata();
  if (!metadata.width || !metadata.height) {
    throw new Error(`Unable to determine image size for: ${config.inputPath}`);
  }

  const overlay = buildSvgOverlay({
    font,
    title,
    subtitle,
    textColor: config.textColor,
    subtitleColor: config.subtitleColor,
    width: metadata.width,
    height: metadata.height,
    titleX: config.titleX,
    bottomAnchorY: config.bottomAnchorY,
    maxTextWidth: config.maxTextWidth,
    maxLines: config.maxLines,
    titleFontSize: config.titleFontSize,
    subtitleFontSize: config.subtitleFontSize,
    lineHeight: config.lineHeight,
  });

  const composited = image.composite([{ input: overlay, top: 0, left: 0 }]);
  const jpgOutputPath = config.outputPath.replace(/\.png$/i, '.jpg');

  await composited.clone().png().toFile(config.outputPath);
  await composited.clone().jpeg({ quality: 92 }).toFile(jpgOutputPath);
}

async function main() {
  for (const config of bannerConfigs) {
    if (!fs.existsSync(config.inputPath)) {
      throw new Error(`Missing template file: ${config.inputPath}`);
    }
  }

  const fontPath = process.env.KHAND_FONT_PATH || path.join(assetsDir, 'fonts/khand-bold.ttf');
  if (!fs.existsSync(fontPath)) {
    throw new Error(`Missing Khand Bold font file: ${fontPath}`);
  }

  const fontBuffer = fs.readFileSync(fontPath);
  const font = opentype.parse(
    fontBuffer.buffer.slice(fontBuffer.byteOffset, fontBuffer.byteOffset + fontBuffer.byteLength)
  );
  const fontName = font.names.fullName?.en || font.names.fontFamily?.en || path.basename(fontPath);
  process.stdout.write(`Loaded font: ${fontName} (${fontPath})\n`);

  const repoSlug = getRepoSlug();
  const repoTitle = formatRepoTitle(repoSlug);
  const subtitle = '';

  for (const config of bannerConfigs) {
    await generateBanner(config, { font, title: repoTitle, subtitle });
  }

  process.stdout.write(`Generated ${bannerConfigs.length * 2} banners for: ${repoTitle}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error.stack || error.message}\n`);
  process.exit(1);
});
