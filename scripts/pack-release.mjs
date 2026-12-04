import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { execSync, spawnSync } from 'node:child_process';
import { encryptConfigToVault } from '../server/vault.js';

const ROOT = path.resolve(process.cwd());
const PKG_PATH = path.join(ROOT, 'package.json');
const API_CONFIG_PATH = path.join(ROOT, 'pos-api.config.json');
const VAULT_PATH = path.join(ROOT, 'pos-api.vault.json');
const UPDATE_CONFIG_PATH = path.join(ROOT, 'update-repo.config.json');
const TEMP_BUILDER_CFG = path.join(ROOT, '.electron-builder.temp.json');

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--password' && argv[i + 1]) out.password = argv[++i];
    else if (a === '--version' && argv[i + 1]) out.version = argv[++i];
    else if (a === '--publish') out.publish = true;
    else if (a === '--no-publish') out.publish = false;
    else if (a === '--no-open') out.noOpen = true;
  }
  return out;
}

function ask(rl, question) {
  return new Promise((resolve) => rl.question(question, (ans) => resolve(ans.trim())));
}

function normalizeSemver(input) {
  const cleaned = String(input || '')
    .trim()
    .replace(/^v/i, '');
  if (!/^\d+(\.\d+){0,2}$/.test(cleaned)) return null;
  const parts = cleaned.split('.').map((n) => parseInt(n, 10));
  while (parts.length < 3) parts.push(0);
  return parts.join('.');
}

function bumpPatch(version) {
  const normalized = normalizeSemver(version) || '1.0.0';
  const parts = normalized.split('.').map((n) => parseInt(n, 10) || 0);
  parts[2] += 1;
  return parts.join('.');
}

function runStep(cmd, args, label) {
  console.log(`\n>> ${label}...`);
  const res = spawnSync(cmd, args, {
    cwd: ROOT,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (res.status !== 0) {
    throw new Error(`${label} thất bại (exit code ${res.status}).`);
  }
}

function getGitHubTokenFromGit() {
  if (process.env.GH_TOKEN) return process.env.GH_TOKEN.trim();
  try {
    const out = execSync('git credential fill', {
      input: 'protocol=https\nhost=github.com\n\n',
      encoding: 'utf8',
    });
    const map = Object.fromEntries(
      out
        .trim()
        .split(/\r?\n/)
        .map((line) => {
          const idx = line.indexOf('=');
          return idx === -1 ? [line, ''] : [line.slice(0, idx), line.slice(idx + 1)];
        })
    );
    return map.password || '';
  } catch {
    return '';
  }
}

async function publishToGitHubReleases({ owner, repo, version, releaseDir }) {
  const token = getGitHubTokenFromGit();
  if (!token) {
    throw new Error('Không lấy được token GitHub từ git credential / GH_TOKEN.');
  }

  const tag = `v${version}`;
  const headers = {
    Authorization: `Bearer ${token}`,
    'User-Agent': 'scan-hang-hong-releaser',
    Accept: 'application/vnd.github+json',
  };

  console.log(`\n>> Dang tao/cap nhat GitHub Release ${tag} tai ${owner}/${repo}...`);

  // Check if release for tag already exists
  let release = null;
  const existingRes = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/releases/tags/${encodeURIComponent(tag)}`,
    { headers }
  );
  if (existingRes.ok) {
    release = await existingRes.json();
  } else {
    const createRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/releases`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tag_name: tag,
        name: `Scan Hàng Hỏng ${tag}`,
        body: `Bản phát hành ${tag} — App Scan Hàng Hỏng (ANS & HAL · Pancake POS).`,
        draft: false,
        prerelease: false,
      }),
    });
    if (!createRes.ok) {
      const txt = await createRes.text();
      throw new Error(`Không tạo được Release trên GitHub (HTTP ${createRes.status}): ${txt}`);
    }
    release = await createRes.json();
  }

  const uploadBase = String(release.upload_url || '').replace(/\{[^}]+\}$/, '');
  const candidateFiles = [
    `Scan-Hang-Hong-Setup-${version}.exe`,
    `Scan-Hang-Hong-Setup-${version}.exe.blockmap`,
    'latest.yml',
  ];

  const existingAssets = Array.isArray(release.assets) ? release.assets : [];

  for (const filename of candidateFiles) {
    const fullPath = path.join(releaseDir, filename);
    if (!fs.existsSync(fullPath)) continue;

    // Delete old asset with same name if re-uploading
    const dup = existingAssets.find((a) => a.name === filename);
    if (dup) {
      await fetch(`https://api.github.com/repos/${owner}/${repo}/releases/assets/${dup.id}`, {
        method: 'DELETE',
        headers,
      });
    }

    const fileBuf = fs.readFileSync(fullPath);
    const sizeMb = (fileBuf.length / (1024 * 1024)).toFixed(1);
    console.log(`   Uploading ${filename} (${sizeMb} MB)...`);

    const contentType = filename.endsWith('.yml')
      ? 'text/yaml'
      : 'application/octet-stream';

    const upRes = await fetch(`${uploadBase}?name=${encodeURIComponent(filename)}`, {
      method: 'POST',
      headers: {
        ...headers,
        'Content-Type': contentType,
      },
      body: fileBuf,
    });

    if (!upRes.ok) {
      const txt = await upRes.text();
      throw new Error(`Upload ${filename} thất bại (HTTP ${upRes.status}): ${txt}`);
    }
  }

  console.log(`\n>> DA DANG CAP NHAT THANH CONG: ${release.html_url}`);
  console.log('>> Tat ca cac may khac se tu dong hien thong bao cap nhat khi mo app!');
}

async function main() {
  const cli = parseArgs(process.argv.slice(2));
  const pkg = JSON.parse(fs.readFileSync(PKG_PATH, 'utf8'));

  if (!fs.existsSync(API_CONFIG_PATH)) {
    throw new Error('Không tìm thấy pos-api.config.json!');
  }
  const apiConfig = JSON.parse(fs.readFileSync(API_CONFIG_PATH, 'utf8'));
  if (!String(apiConfig?.pancake?.api_key || '').trim()) {
    throw new Error('pos-api.config.json chưa có api_key! Hãy điền API trước khi đóng gói.');
  }

  let updateRepo = { github_owner: '', github_repo: 'scan-hang-hong' };
  if (fs.existsSync(UPDATE_CONFIG_PATH)) {
    try {
      updateRepo = { ...updateRepo, ...JSON.parse(fs.readFileSync(UPDATE_CONFIG_PATH, 'utf8')) };
    } catch {
      // ignore
    }
  }
  const hasGitHub = Boolean(String(updateRepo.github_owner || '').trim());

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  let password = cli.password || '';
  let nextVersion = cli.version || '';
  let shouldPublish = cli.publish;

  try {
    console.log('==========================================================');
    console.log('   DONG GOI APP SCAN HANG HONG (SETUP .EXE + MA HOA API)');
    console.log('==========================================================');
    console.log(`Phien ban hien tai: v${pkg.version}`);
    if (hasGitHub) {
      console.log(`Kenh tu dong cap nhat: GitHub ${updateRepo.github_owner}/${updateRepo.github_repo}`);
    } else {
      console.log('Kenh tu dong cap nhat: Chua dien github_owner trong update-repo.config.json');
    }
    console.log('');

    while (!nextVersion) {
      const currentClean = normalizeSemver(pkg.version) || '1.0.0';
      const suggested = bumpPatch(currentClean);
      const ansVer = await ask(
        rl,
        `Nhap so phien ban (Enter de giu ${currentClean}, hoac nhap ${suggested} / 1.2): `
      );
      const parsed = normalizeSemver(ansVer || currentClean);
      if (!parsed) {
        console.log('Phien ban khong hop le! Vui long nhap dang so nhu 1.1 hoac 1.1.0.\n');
        continue;
      }
      nextVersion = parsed;
    }
    nextVersion = normalizeSemver(nextVersion) || '1.0.0';

    while (!password) {
      const p1 = await ask(rl, 'Nhap MAT KHAU RIENG de ma hoa API cho cac may khac: ');
      if (!p1) {
        console.log('Mat khau khong duoc de trong!');
        continue;
      }
      const p2 = await ask(rl, 'Nhap lai mat khau de xac nhan: ');
      if (p1 !== p2) {
        console.log('Hai lan nhap khong khop, vui long nhap lai!\n');
        continue;
      }
      password = p1;
    }

    if (shouldPublish === undefined && hasGitHub) {
      const ansPub = await ask(
        rl,
        `Tu dong dang ban v${nextVersion} len GitHub Releases de cac may khac cap nhat? (Y/n): `
      );
      shouldPublish = ansPub === '' || /^y(es)?$/i.test(ansPub);
    }
  } finally {
    rl.close();
  }

  if (nextVersion !== pkg.version) {
    pkg.version = nextVersion;
    fs.writeFileSync(PKG_PATH, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
    console.log(`Da cap nhat package.json -> v${nextVersion}`);
  }

  // 1. Encrypt API config -> pos-api.vault.json (AES-256-GCM)
  const vaultObj = encryptConfigToVault(
    {
      pancake: apiConfig.pancake,
      carriers: apiConfig.carriers,
      options: apiConfig.options,
    },
    password
  );
  fs.writeFileSync(VAULT_PATH, JSON.stringify(vaultObj, null, 2) + '\n', 'utf8');
  console.log('Da ma hoa API vao pos-api.vault.json (AES-256-GCM).');

  // 2. Build dynamic electron-builder config (excludes src/, plain pos-api.config.json, data/)
  const builderConfig = {
    appId: 'com.scanhanghong.pos',
    productName: 'Scan Hang Hong',
    directories: {
      output: 'release',
    },
    asar: true,
    files: [
      'dist/**/*',
      'server/**/*',
      'electron/**/*',
      'assets/**/*',
      'pos-api.vault.json',
      'package.json',
      '!src/**/*',
      '!data/**/*',
      '!scripts/**/*',
      '!pos-api.config.json',
      '!update-repo.config.json',
      '!**/*.bat',
      '!**/*.vbs',
      '!**/*.lnk',
      '!README.md',
    ],
    extraResources: [
      {
        from: 'sound',
        to: 'sound',
        filter: ['**/*'],
      },
    ],
    win: {
      target: [
        {
          target: 'nsis',
          arch: ['x64'],
        },
      ],
      icon: 'assets/app-icon.ico',
      artifactName: 'Scan-Hang-Hong-Setup-${version}.${ext}',
    },
    nsis: {
      oneClick: false,
      perMachine: false,
      allowToChangeInstallationDirectory: true,
      createDesktopShortcut: true,
      createStartMenuShortcut: true,
      shortcutName: 'Scan Hàng Hỏng',
      uninstallDisplayName: 'Scan Hàng Hỏng',
    },
  };

  if (hasGitHub) {
    builderConfig.publish = [
      {
        provider: 'github',
        owner: String(updateRepo.github_owner).trim(),
        repo: String(updateRepo.github_repo || 'scan-hang-hong').trim(),
        releaseType: 'release',
      },
    ];
  }

  fs.writeFileSync(TEMP_BUILDER_CFG, JSON.stringify(builderConfig, null, 2), 'utf8');

  try {
    // 3. Build production frontend
    runStep('npm', ['run', 'build'], 'Build giao dien san xuat (Vite)');

    // 4. Package NSIS Windows installer (.exe) + latest.yml
    runStep(
      'npx',
      ['electron-builder', '--win', 'nsis', '--config', '.electron-builder.temp.json', '--publish', 'never'],
      'Dong goi file cai dat Windows Setup (.exe)'
    );

    const releaseDir = path.join(ROOT, 'release');

    // 5. Optionally auto-publish to GitHub Releases
    if (shouldPublish && hasGitHub) {
      await publishToGitHubReleases({
        owner: String(updateRepo.github_owner).trim(),
        repo: String(updateRepo.github_repo || 'scan-hang-hong').trim(),
        version: pkg.version,
        releaseDir,
      });
    }

    console.log('\n==========================================================');
    console.log(`HOAN TAT! File cai dat nam trong thu muc: ${releaseDir}`);
    console.log(`- Scan-Hang-Hong-Setup-${pkg.version}.exe  (Gui file nay sang may khac)`);
    console.log('==========================================================\n');

    if (!cli.noOpen && process.platform === 'win32') {
      spawnSync('explorer.exe', [releaseDir], { stdio: 'ignore' });
    }
  } finally {
    if (fs.existsSync(TEMP_BUILDER_CFG)) fs.unlinkSync(TEMP_BUILDER_CFG);
    if (fs.existsSync(VAULT_PATH)) fs.unlinkSync(VAULT_PATH);
  }
}

main().catch((err) => {
  console.error('\n[LOI DONG GOI]:', err?.message || err);
  if (fs.existsSync(TEMP_BUILDER_CFG)) fs.unlinkSync(TEMP_BUILDER_CFG);
  if (fs.existsSync(VAULT_PATH)) fs.unlinkSync(VAULT_PATH);
  process.exit(1);
});
