package com.xcard.tts;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Build;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Log;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.JSObject;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@CapacitorPlugin(name = "XcardTTS")
public class XcardTTSPlugin extends Plugin {
    private static final String TAG = "XcardTTS";

    private volatile TextToSpeech tts;
    private volatile boolean ready = false;
    private volatile boolean failed = false;
    private volatile boolean initializing = false;
    private final List<PluginCall> pendingCalls = new ArrayList<>();
    private AudioManager audioManager;
    private AudioFocusRequest focusRequest;
    private AudioAttributes audioAttributes;

    @Override
    public void load() {
        audioManager = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        if (Build.VERSION.SDK_INT >= 21) {
            audioAttributes = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                .build();
        }
        initEngine();
    }

    private void initEngine() {
        synchronized (pendingCalls) {
            if (initializing) return;
            initializing = true;
            failed = false;
            ready = false;
        }
        TextToSpeech old = tts;
        if (old != null) {
            try { old.stop(); old.shutdown(); } catch (Exception ignored) {}
        }
        tts = new TextToSpeech(getContext().getApplicationContext(), status -> {
            List<PluginCall> queued;
            TextToSpeech engine = tts;
            boolean ok = (status == TextToSpeech.SUCCESS && engine != null);
            if (ok) {
                if (Build.VERSION.SDK_INT >= 21 && audioAttributes != null) {
                    engine.setAudioAttributes(audioAttributes);
                }
                engine.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override public void onStart(String utteranceId) {}
                    @Override public void onDone(String utteranceId) { abandonFocus(); }
                    @Override public void onError(String utteranceId) {
                        Log.w(TAG, "TTS utterance error id=" + utteranceId);
                        abandonFocus();
                    }
                    @Override public void onError(String utteranceId, int errorCode) {
                        Log.w(TAG, "TTS utterance error id=" + utteranceId + " code=" + errorCode);
                        abandonFocus();
                    }
                });
            } else {
                Log.w(TAG, "TTS initialization failed status=" + status);
            }

            synchronized (pendingCalls) {
                initializing = false;
                ready = ok;
                failed = !ok;
                queued = new ArrayList<>(pendingCalls);
                pendingCalls.clear();
            }

            for (PluginCall call : queued) {
                if (ok) {
                    speakNow(call);
                } else {
                    call.reject("Android voice engine initialization failed");
                }
            }
        });
    }

    private void requestFocus() {
        if (audioManager == null) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && audioAttributes != null) {
                if (focusRequest == null) {
                    focusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
                        .setAudioAttributes(audioAttributes)
                        .setOnAudioFocusChangeListener(change -> {})
                        .build();
                }
                audioManager.requestAudioFocus(focusRequest);
            } else {
                audioManager.requestAudioFocus(null, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK);
            }
        } catch (Exception e) {
            Log.w(TAG, "Audio focus request failed: " + e.getClass().getSimpleName());
        }
    }

    private void abandonFocus() {
        if (audioManager == null) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && focusRequest != null) {
                audioManager.abandonAudioFocusRequest(focusRequest);
            } else {
                audioManager.abandonAudioFocus(null);
            }
        } catch (Exception ignored) {}
    }

    @PluginMethod
    public void getAudioStatus(PluginCall call) {
        JSObject r = new JSObject();
        r.put("ready", ready);
        r.put("failed", failed);
        r.put("initializing", initializing);
        if (audioManager != null) {
            r.put("mediaVolume", audioManager.getStreamVolume(AudioManager.STREAM_MUSIC));
            r.put("mediaMaxVolume", audioManager.getStreamMaxVolume(AudioManager.STREAM_MUSIC));
            r.put("notificationVolume", audioManager.getStreamVolume(AudioManager.STREAM_NOTIFICATION));
            r.put("ringerMode", audioManager.getRingerMode());
        }
        call.resolve(r);
    }

    @PluginMethod
    public void speak(PluginCall call) {
        boolean runNow = false;
        boolean needReinit = false;

        synchronized (pendingCalls) {
            if (ready && tts != null) {
                runNow = true;
            } else {
                pendingCalls.add(call);
                if (failed || tts == null) {
                    needReinit = true;
                }
            }
        }

        if (needReinit) {
            initEngine();
        } else if (runNow) {
            speakNow(call);
        }
    }

    private void speakNow(PluginCall call) {
        try {
            TextToSpeech engine = tts;
            if (engine == null || !ready) {
                call.reject("Android voice engine unavailable");
                return;
            }

            String text = call.getString("text", "");
            String language = call.getString("lang", "en-IN");
            double rate = call.getDouble("rate", 0.95);

            if (text.trim().isEmpty()) {
                call.reject("Voice text is empty");
                return;
            }

            Locale locale = Locale.forLanguageTag(language);
            int result = engine.setLanguage(locale);
            String resolvedLanguage = language;

            if (result == TextToSpeech.LANG_MISSING_DATA ||
                result == TextToSpeech.LANG_NOT_SUPPORTED) {
                if (!"hi-IN".equalsIgnoreCase(language)) {
                    result = engine.setLanguage(Locale.US);
                    resolvedLanguage = "en-US";
                }
                if (result == TextToSpeech.LANG_MISSING_DATA ||
                    result == TextToSpeech.LANG_NOT_SUPPORTED) {
                    call.reject("Voice data unavailable for " + language);
                    return;
                }
            }

            if (Build.VERSION.SDK_INT >= 21 && audioAttributes != null) {
                engine.setAudioAttributes(audioAttributes);
            }
            engine.setSpeechRate((float) Math.max(0.5, Math.min(2.0, rate)));
            requestFocus();

            Bundle params = new Bundle();
            params.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, 1.0f);
            if (audioManager != null && audioManager.getStreamVolume(AudioManager.STREAM_MUSIC) == 0) {
                Log.w(TAG, "Media volume is 0; voice alert may be inaudible");
            }

            int speakResult = engine.speak(
                text,
                TextToSpeech.QUEUE_ADD,
                params,
                UUID.randomUUID().toString()
            );

            if (speakResult == TextToSpeech.ERROR) {
                abandonFocus();
                call.reject("Android could not start voice playback");
                return;
            }

            JSObject response = new JSObject();
            response.put("started", true);
            response.put("language", resolvedLanguage);
            if (audioManager != null) {
                response.put("mediaVolume", audioManager.getStreamVolume(AudioManager.STREAM_MUSIC));
            }
            call.resolve(response);

        } catch (Exception e) {
            abandonFocus();
            call.reject("Native voice playback failed: " + e.getMessage());
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        TextToSpeech engine = tts;
        if (engine != null && ready) {
            engine.stop();
        }
        abandonFocus();
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        List<PluginCall> queued;

        synchronized (pendingCalls) {
            ready = false;
            failed = true;
            initializing = false;
            queued = new ArrayList<>(pendingCalls);
            pendingCalls.clear();
        }

        for (PluginCall call : queued) {
            call.reject("XCard voice engine closed");
        }

        abandonFocus();
        TextToSpeech engine = tts;
        tts = null;

        if (engine != null) {
            engine.stop();
            engine.shutdown();
        }

        super.handleOnDestroy();
    }
}
