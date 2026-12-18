# Add project specific ProGuard/R8 rules here.
# JagaSaku uses WebView @JavascriptInterface bridges, Capacitor plugins,
# Android FileProvider, and native reflection that must remain intact in release builds.

# Preserve attributes needed by WebView @JavascriptInterface and Capacitor reflection
-keepattributes JavascriptInterface,Annotation,Signature,InnerClasses,EnclosingMethod

# Keep all @JavascriptInterface classes and methods
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Keep MainActivity and its JS bridges + native updater classes
-keep class com.cashflow.smartfinance.MainActivity { *; }
-keep class com.cashflow.smartfinance.MainActivity$* { *; }
-keep class com.cashflow.smartfinance.JagaSakuWidgetProvider { *; }
-keep class com.cashflow.smartfinance.QuickWidgetActionActivity { *; }
-keep class com.cashflow.smartfinance.SelfUpdaterManager** { *; }
-keep class com.cashflow.smartfinance.SelfUpdateInstallReceiver { *; }

# Keep Capacitor runtime & plugin reflection hooks
-keep class com.getcapacitor.** { *; }
-keepclassmembers class * extends com.getcapacitor.Plugin { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod <methods>;
}
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keep @com.getcapacitor.NativePlugin class * { *; }

# Keep all 7 Capacitor plugins used by JagaSaku
-keep class com.capacitorjs.plugins.app.** { *; }
-keep class com.capacitorjs.plugins.camera.** { *; }
-keep class com.capacitorjs.plugins.filesystem.** { *; }
-keep class com.capacitorjs.plugins.haptics.** { *; }
-keep class com.capacitorjs.plugins.localnotifications.** { *; }
-keep class com.capacitorjs.plugins.splashscreen.** { *; }
-keep class com.capacitorjs.plugins.statusbar.** { *; }

# Keep Cordova SplashScreen shim, Camera library, and AndroidX FileProvider
-keep class org.apache.cordova.** { *; }
-keep class io.ionic.libs.ioncameralib.** { *; }
-keep class androidx.core.content.FileProvider { *; }
