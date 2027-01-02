package br.livecity.app;

import android.app.AppOpsManager;
import android.content.ComponentName;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// Ajustes do celular que decidem se os avisos chegam com o app fechado. O Android só deixa pedir ou abrir a tela: quem liga é a pessoa
@CapacitorPlugin(name = "Celular")
public class Celular extends Plugin {

    private boolean abrir(Intent i) {
        try {
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    private Uri app() {
        return Uri.parse("package:" + getContext().getPackageName());
    }

    private void responder(PluginCall call, boolean ok) {
        JSObject r = new JSObject();
        r.put("ok", ok);
        call.resolve(r);
    }

    @PluginMethod
    public void estado(PluginCall call) {
        JSObject r = new JSObject();
        PowerManager p = getContext().getSystemService(PowerManager.class);
        r.put("bateria", p == null || p.isIgnoringBatteryOptimizations(getContext().getPackageName()));
        boolean xiaomi = "xiaomi".equalsIgnoreCase(Build.MANUFACTURER);
        r.put("xiaomi", xiaomi);
        String inicio = "";
        if (xiaomi) {
            try { // 10008 é o "Início automático" do Xiaomi
                Object v = AppOpsManager.class.getMethod("checkOpNoThrow", int.class, int.class, String.class).invoke(
                    getContext().getSystemService(AppOpsManager.class), 10008, android.os.Process.myUid(), getContext().getPackageName());
                inicio = Integer.valueOf(AppOpsManager.MODE_ALLOWED).equals(v) ? "sim" : "nao";
            } catch (Throwable e) {
                inicio = "";
            }
        }
        r.put("inicio", inicio);
        r.put("som", true); // esta montagem traz o som da gota (res/raw)
        r.put("loja", getContext().getResources().getBoolean(R.bool.loja));
        call.resolve(r);
    }

    @PluginMethod
    public void pedirBateria(PluginCall call) {
        // na Google Play, abre a lista do Android em vez do pedido direto, que a loja restringe
        boolean loja = getContext().getResources().getBoolean(R.bool.loja);
        responder(call, abrir(loja ? new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS) : new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, app())) || abrir(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, app())));
    }

    @PluginMethod
    public void abrirInicio(PluginCall call) {
        Intent i = new Intent().setComponent(new ComponentName("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity"));
        responder(call, abrir(i) || abrir(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, app())));
    }

    @PluginMethod
    public void abrirAvisos(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
        responder(call, abrir(i) || abrir(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, app())));
    }
}
