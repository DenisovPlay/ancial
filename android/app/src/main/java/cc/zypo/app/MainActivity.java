package cc.zypo.app;

import android.animation.Animator;
import android.animation.AnimatorListenerAdapter;
import android.animation.AnimatorSet;
import android.animation.ObjectAnimator;
import android.animation.ValueAnimator;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.animation.LinearInterpolator;
import android.window.SplashScreenView;

import androidx.annotation.RequiresApi;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (level >= TRIM_MEMORY_UI_HIDDEN && getBridge() != null) {
            getBridge().triggerWindowJSEvent("zypoMemoryWarning");
        }
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Локальные плагины регистрируются до super.onCreate: там Capacitor создаёт мост и грузит страницу.
        registerPlugin(ZypoWebViewPlugin.class);
        // Никаких обращений к окну (EdgeToEdge.enable и т.п.) до super.onCreate: decorView создался бы со стартовой
        // темой (сплэш) и в окно встроился бы системный ActionBar с заголовком «Zypo» — BridgeActivity переключает
        // тему на AppTheme.NoActionBar только внутри onCreate. От края до края и отступы — SystemBars (capacitor.config.ts).
        super.onCreate(savedInstanceState);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            // Capacitor still controls when the splash ends (the web app calls hide after hydration).
            // Replace only the system exit animation, not its keep-on-screen condition.
            getSplashScreen().setOnExitAnimationListener(this::animateSplashExit);
        }
    }

    @RequiresApi(Build.VERSION_CODES.S)
    private void animateSplashExit(SplashScreenView splash) {
        View wordmark = splash.getIconView();
        if (wordmark == null || !ValueAnimator.areAnimatorsEnabled()) {
            removeSplash(splash);
            return;
        }

        // Match the native iOS wordmark zoom while revealing the first WebView frame.
        AnimatorSet exit = new AnimatorSet();
        exit.playTogether(
            ObjectAnimator.ofFloat(wordmark, View.SCALE_X, 1f, 7f),
            ObjectAnimator.ofFloat(wordmark, View.SCALE_Y, 1f, 7f),
            ObjectAnimator.ofFloat(splash, View.ALPHA, 1f, 0f)
        );
        exit.setDuration(140);
        exit.setInterpolator(new LinearInterpolator());
        exit.addListener(new AnimatorListenerAdapter() {
            @Override
            public void onAnimationEnd(Animator animation) {
                removeSplash(splash);
            }
        });
        exit.start();
    }

    @RequiresApi(Build.VERSION_CODES.S)
    private void removeSplash(SplashScreenView splash) {
        splash.remove();
        getSplashScreen().clearOnExitAnimationListener();
    }
}
