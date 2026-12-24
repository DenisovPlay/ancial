package cc.zypo.app;

import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;

import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebViewClient;

import java.io.IOException;
import java.io.InputStream;
import java.util.Collections;
import java.util.regex.Pattern;

/** Открывает HTML статической страницы по её адресу, сохраняя загрузчик Capacitor для остальных запросов. */
final class ZypoWebViewClient extends BridgeWebViewClient {
    private static final Pattern PAGE_PATH = Pattern.compile("/(?:[a-zA-Z0-9_-]+/)*[a-zA-Z0-9_-]+/?");
    private final Bridge bridge;
    private final Uri localOrigin;

    ZypoWebViewClient(Bridge bridge) {
        super(bridge);
        this.bridge = bridge;
        this.localOrigin = Uri.parse(bridge.getLocalUrl());
    }

    @Override
    public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
        Uri url = request.getUrl();
        String path = url.getEncodedPath();
        if (request.isForMainFrame() && "GET".equals(request.getMethod())
            && localOrigin.getScheme().equals(url.getScheme())
            && localOrigin.getEncodedAuthority().equals(url.getEncodedAuthority())
            && Bridge.DEFAULT_WEB_ASSET_DIR.equals(bridge.getServerBasePath())
            && path != null && PAGE_PATH.matcher(path).matches()) {
            String asset = Bridge.DEFAULT_WEB_ASSET_DIR + path + (path.endsWith("/") ? "index.html" : "/index.html");
            try {
                InputStream html = view.getContext().getAssets().open(asset);
                InputStream response = bridge.getLocalServer().getJavaScriptInjectedStream(html);
                if (response != html) {
                    html.close();
                }
                return new WebResourceResponse("text/html", "UTF-8", 200, "OK",
                    Collections.singletonMap("Cache-Control", "no-cache"), response);
            } catch (IOException missingPage) {
                // Для динамических путей ранний скрипт Next находит заготовку из корневого HTML.
            }
        }
        return super.shouldInterceptRequest(view, request);
    }
}
