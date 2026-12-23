package com.shubham.claycalc;

import android.annotation.SuppressLint;
import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.activity.OnBackPressedCallback;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

public class MainActivity extends AppCompatActivity {

    private View rootView;
    private WebView webView;
    private OnBackPressedCallback backCallback;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Enable edge-to-edge across API 24-36 using existing AndroidX Core APIs.
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);

        setContentView(R.layout.activity_main);

        rootView = findViewById(R.id.root);
        webView = findViewById(R.id.webview);

        // Apply initial native bar icon appearance matching OS night mode
        // before the WebView finishes loading any user preference from localStorage.
        applyNativeTheme(isOsNightMode());

        // Apply system bars, display cutout, and IME insets to the native container
        // and consume them so Chromium WebView does not apply duplicate CSS safe-area padding.
        ViewCompat.setOnApplyWindowInsetsListener(rootView, (view, windowInsets) -> {
            Insets insets = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars()
                            | WindowInsetsCompat.Type.displayCutout()
                            | WindowInsetsCompat.Type.ime()
            );
            view.setPadding(insets.left, insets.top, insets.right, insets.bottom);
            return WindowInsetsCompat.CONSUMED;
        });
        ViewCompat.requestApplyInsets(rootView);

        // Prevent a white WebView frame before CSS paints.
        webView.setBackgroundColor(Color.TRANSPARENT);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);

        backCallback = new OnBackPressedCallback(false) {
            @Override
            public void handleOnBackPressed() {
                if (webView != null && webView.canGoBack()) {
                    webView.goBack();
                    // goBack() is asynchronous in Chromium; re-check after the current frame
                    // in addition to doUpdateVisitedHistory() / onPageFinished().
                    webView.post(MainActivity.this::updateBackCallback);
                } else {
                    // Safety fallback if history cleared asynchronously: disable first to avoid recursion.
                    setEnabled(false);
                    if (!isFinishing() && !isDestroyed()) {
                        getOnBackPressedDispatcher().onBackPressed();
                    }
                }
            }
        };
        getOnBackPressedDispatcher().addCallback(this, backCallback);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void doUpdateVisitedHistory(WebView view, String url, boolean isReload) {
                super.doUpdateVisitedHistory(view, url, isReload);
                updateBackCallback();
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                updateBackCallback();
                syncNativeThemeFromWebView();
            }
        });
        webView.setWebChromeClient(new WebChromeClient());

        webView.loadUrl("file:///android_asset/index.html");
    }

    @Override
    protected void onResume() {
        super.onResume();
        syncNativeThemeFromWebView();
    }

    private void updateBackCallback() {
        if (backCallback != null) {
            backCallback.setEnabled(webView != null && webView.canGoBack());
        }
    }

    private boolean isOsNightMode() {
        int nightMask = getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        return nightMask == Configuration.UI_MODE_NIGHT_YES;
    }

    private void applyNativeTheme(boolean dark) {
        if (rootView != null) {
            int bgColor = ContextCompat.getColor(
                    this,
                    dark ? R.color.clay_bg_dark : R.color.clay_bg
            );
            rootView.setBackgroundColor(bgColor);
        }
        WindowInsetsControllerCompat controller =
                WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (controller != null) {
            controller.setAppearanceLightStatusBars(!dark);
            controller.setAppearanceLightNavigationBars(!dark);
        }
    }

    /**
     * One-way read of the active data-theme attribute (set from localStorage key
     * "claycalc.theme" or OS preference by theme-init.js). No addJavascriptInterface used.
     */
    private void syncNativeThemeFromWebView() {
        if (webView == null) {
            return;
        }
        webView.evaluateJavascript(
                "document.documentElement ? document.documentElement.dataset.theme : ''",
                value -> {
                    if (isFinishing() || isDestroyed() || value == null) {
                        return;
                    }
                    if ("\"dark\"".equals(value)) {
                        applyNativeTheme(true);
                    } else if ("\"light\"".equals(value)) {
                        applyNativeTheme(false);
                    }
                }
        );
    }
}
