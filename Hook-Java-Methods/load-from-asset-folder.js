Java.perform(function() {
var webView = Java.use("android.webkit.WebView");
webView.loadUrl.overload("java.lang.String").implementation = function(url) {
var file_path = 'file:///android_asset/' + url;
        this.loadUrl.overload("java.lang.String").call(this, file_path);
}
});
