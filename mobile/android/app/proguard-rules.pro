# Capacitor / Cordova keep rules
-keep class com.getcapacitor.** { *; }
-keep class com.allsheba.app.** { *; }
-keep class org.apache.cordova.** { *; }

# WebView JavaScript interfaces
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Keep annotation metadata used by Capacitor plugin reflection
-keepattributes *Annotation*, Signature, InnerClasses, EnclosingMethod
