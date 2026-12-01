package com.fretlab.app;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Intent;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.util.Base64;
import android.webkit.WebView;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.WebViewListener;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.io.OutputStream;
import java.util.UUID;

/** Streams the finished take to one document explicitly created by the user. */
@CapacitorPlugin(name = "MixDocuments")
public class MixDocumentsPlugin extends Plugin {
    private boolean choosing;
    private String session;
    private Uri destination;
    private OutputStream output;
    private long size;
    private long written;

    @Override
    public void load() {
        bridge.addWebViewListener(new WebViewListener() {
            @Override
            public void onPageStarted(WebView webView) {
                // A full WebView navigation discards the JavaScript Blob and its pending calls.
                execute(MixDocumentsPlugin.this::abandon);
            }
        });
    }

    @PluginMethod
    public synchronized void choose(PluginCall call) {
        String name = call.getString("name", "");
        String type = call.getString("mimeType", "");
        if (choosing || session != null) {
            call.reject("Un enregistrement de fichier est déjà en cours.");
            return;
        }
        if (name.isEmpty() || name.contains("/") || name.contains("\\")
            || !type.matches("(audio/[a-zA-Z0-9.+-]+|video/(mp4|webm))") || call.getData().optLong("size", 0) <= 0) {
            call.reject("Format de fichier audio invalide.");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType(type)
            .putExtra(Intent.EXTRA_TITLE, name)
            .putExtra(Intent.EXTRA_LOCAL_ONLY, true);
        choosing = true;
        getActivity().runOnUiThread(() -> launchPicker(call, intent));
    }

    private synchronized void launchPicker(PluginCall call, Intent intent) {
        if (!choosing) {
            call.reject("La prise a été interrompue.");
            return;
        }
        try {
            startActivityForResult(call, intent, "documentChosen");
        } catch (RuntimeException error) {
            choosing = false;
            call.reject("Le sélecteur de fichiers est indisponible.", error);
        }
    }

    @ActivityCallback
    private void documentChosen(PluginCall call, ActivityResult result) {
        // The callback runs on the UI thread; document providers can block on I/O.
        execute(() -> openDocument(call, result));
    }

    private synchronized void openDocument(PluginCall call, ActivityResult result) {
        boolean requestedHere = choosing;
        choosing = false;
        Uri uri = result.getData() == null ? null : result.getData().getData();
        if (result.getResultCode() != Activity.RESULT_OK || uri == null) {
            if (call != null) call.resolve(new JSObject());
            return;
        }
        if (!ContentResolver.SCHEME_CONTENT.equals(uri.getScheme())) {
            if (call != null) call.reject("Destination du fichier invalide.");
            return;
        }
        // A recreated activity no longer has the WebView that owns the Blob.
        if (!requestedHere || call == null) {
            deleteNewDocument(uri);
            if (call != null) call.reject("La prise a été interrompue.");
            return;
        }
        destination = uri;
        try {
            output = getContext().getContentResolver().openOutputStream(uri, "w");
            if (output == null) throw new IOException("No output stream");
            written = 0;
            size = call.getData().optLong("size", 0);
            session = UUID.randomUUID().toString();
            JSObject response = new JSObject();
            response.put("id", session);
            call.resolve(response);
        } catch (IOException | RuntimeException error) {
            discard();
            call.reject("Impossible d’ouvrir ce fichier en écriture.", error);
        }
    }

    @PluginMethod
    public synchronized void append(PluginCall call) {
        if (!matches(call)) return;
        String data = call.getString("data", "");
        try {
            if (call.getData().optLong("offset", -1) != written || data.isEmpty() || data.length() > 32768) {
                throw new IOException("Invalid chunk");
            }
            byte[] bytes = Base64.decode(data, Base64.NO_WRAP);
            if (bytes.length == 0 || bytes.length > size - written) throw new IOException("Invalid length");
            output.write(bytes);
            written += bytes.length;
            call.resolve();
        } catch (IOException | RuntimeException error) {
            discard();
            call.reject("Impossible d’écrire le mix sur l’appareil.", error);
        }
    }

    @PluginMethod
    public synchronized void finish(PluginCall call) {
        if (!matches(call)) return;
        try {
            if (written != size) throw new IOException("Incomplete mix");
            output.close();
            output = null;
            destination = null;
            session = null;
            call.resolve();
        } catch (IOException | RuntimeException error) {
            discard();
            call.reject("Impossible de terminer l’enregistrement du fichier.", error);
        }
    }

    @PluginMethod
    public synchronized void cancel(PluginCall call) {
        if (session != null && session.equals(call.getString("id"))) discard();
        call.resolve();
    }

    private boolean matches(PluginCall call) {
        if (session != null && session.equals(call.getString("id"))) return true;
        call.reject("Cet export n’est plus actif.");
        return false;
    }

    private void deleteNewDocument(Uri document) {
        try { DocumentsContract.deleteDocument(getContext().getContentResolver(), document); }
        catch (IOException | RuntimeException ignored) { /* The provider may already have removed it. */ }
    }

    private void discard() {
        if (output != null) {
            try { output.close(); } catch (IOException | RuntimeException ignored) {}
            output = null;
        }
        if (destination != null) deleteNewDocument(destination);
        destination = null;
        session = null;
    }

    private synchronized void abandon() {
        choosing = false;
        discard();
    }

    @Override
    protected void handleOnDestroy() {
        abandon();
    }
}
