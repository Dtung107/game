import fs from 'node:fs';
import path from 'node:path';

const stylesPath = path.resolve('android/app/src/main/res/values/styles.xml');
if (fs.existsSync(stylesPath)) {
  let xml = fs.readFileSync(stylesPath, 'utf8');
  if (!xml.includes('android:windowFullscreen')) {
    xml = xml.replace(
      '<style name="AppTheme.NoActionBar" parent="Theme.AppCompat.DayNight.NoActionBar">',
      `<style name="AppTheme.NoActionBar" parent="Theme.AppCompat.DayNight.NoActionBar">
        <item name="android:windowFullscreen">true</item>
        <item name="android:windowLayoutInDisplayCutoutMode">shortEdges</item>`
    );
    fs.writeFileSync(stylesPath, xml, 'utf8');
  }
}

// Lock Android APK orientation to sensorLandscape
const manifestPath = path.resolve('android/app/src/main/AndroidManifest.xml');
if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, 'utf8');
  if (!manifest.includes('android:screenOrientation')) {
    manifest = manifest.replace(
      /<activity\b([^>]*android:name="[^"]*MainActivity"[^>]*)>/,
      '<activity$1 android:screenOrientation="sensorLandscape">'
    );
    fs.writeFileSync(manifestPath, manifest, 'utf8');
  }
}

// Wire custom 8-bit icon into Android launcher mipmaps
const resDir = path.resolve('android/app/src/main/res');
const stdIcon = path.resolve('public/pwa-512x512.png');
const maskIcon = path.resolve('public/pwa-maskable-512x512.png');
if (fs.existsSync(resDir) && fs.existsSync(stdIcon)) {
  const mipmaps = [
    'mipmap-mdpi',
    'mipmap-hdpi',
    'mipmap-xhdpi',
    'mipmap-xxhdpi',
    'mipmap-xxxhdpi',
  ];
  for (const dirName of mipmaps) {
    const targetDir = path.join(resDir, dirName);
    if (fs.existsSync(targetDir)) {
      fs.copyFileSync(stdIcon, path.join(targetDir, 'ic_launcher.png'));
      fs.copyFileSync(stdIcon, path.join(targetDir, 'ic_launcher_round.png'));
      if (fs.existsSync(maskIcon)) {
        fs.copyFileSync(maskIcon, path.join(targetDir, 'ic_launcher_foreground.png'));
      }
    }
  }
  const bgXml = path.join(resDir, 'values', 'ic_launcher_background.xml');
  if (fs.existsSync(bgXml)) {
    fs.writeFileSync(
      bgXml,
      `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#0E4A1B</color>\n</resources>\n`,
      'utf8'
    );
  }
}

const mainActivityPath = path.resolve(
  'android/app/src/main/java/com/retro/bomberman1985/MainActivity.java'
);
fs.mkdirSync(path.dirname(mainActivityPath), { recursive: true });
fs.writeFileSync(
  mainActivityPath,
  `package com.retro.bomberman1985;

import android.os.Build;
import android.os.Bundle;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  @Override
  protected void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      WindowManager.LayoutParams lp = getWindow().getAttributes();
      lp.layoutInDisplayCutoutMode =
          WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
      getWindow().setAttributes(lp);
    }
    hideSystemBars();
    if (this.bridge != null && this.bridge.getWebView() != null) {
      this.bridge.getWebView().addJavascriptInterface(new Object() {
        @JavascriptInterface
        public void exitApp() {
          runOnUiThread(() -> finishAffinity());
        }
      }, "AndroidHost");
    }
  }

  @Override
  public void onWindowFocusChanged(boolean hasFocus) {
    super.onWindowFocusChanged(hasFocus);
    if (hasFocus) {
      hideSystemBars();
    }
  }

  private void hideSystemBars() {
    WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
    WindowInsetsControllerCompat controller =
        WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
    if (controller != null) {
      controller.hide(WindowInsetsCompat.Type.systemBars());
      controller.setSystemBarsBehavior(
          WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
    }
  }
}
`,
  'utf8'
);

console.log('Patched Android MainActivity, landscape orientation, launcher icons, and fullscreen styles.');
