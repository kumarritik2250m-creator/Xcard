package com.xcard.notificationreader;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.BitmapDrawable;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.Icon;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Bundle;
import android.os.Parcelable;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.os.Build;
import android.Manifest;
import android.content.pm.PackageManager;
import android.util.Log;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.regex.Pattern;
import org.json.JSONObject;

public class XcardNotificationListener extends NotificationListenerService {
 private static final String TAG="XcardNotifListener";
 private static final String CHANNEL="xcard_native_background_v2";
 private static final String SILENT_CHANNEL="xcard_native_background_silent_v1";
 private static final int MAX_PENDING_SPEECH=10;
 private static final long MAX_ALERT_AGE_MS=XcardAlertGuard.DEFAULT_MAX_AGE_MS;
 private static final Pattern PAYMENT_HINT_PATTERN=Pattern.compile("(?:₹|\\brs\\.?|\\binr\\b|\\b(?:debited|credited|paid|received|withdrawn|deposited|refund(?:ed)?)\\b)",Pattern.CASE_INSENSITIVE);
 private TextToSpeech voice;
 private volatile boolean voiceReady=false;
 private volatile boolean voiceInitFailed=false;
 private AudioManager audioManager;
 private AudioFocusRequest focusRequest;
 private AudioAttributes speechAttributes;
 private static final Object ALERT_DISPATCH_LOCK=new Object();
 private final AtomicInteger activeUtterances=new AtomicInteger(0);
 private final List<PendingSpeech> pendingSpeech=new ArrayList<>();
 private final Set<String> pendingSpeechKeys=new HashSet<>();

 private static final class PendingSpeech {
  final String eventId, alertKey, contentKey, channel, text, lang;
  final long eventTime;
  final XcardPaymentParser.Payment payment;
  PendingSpeech(String eventId,String alertKey,String contentKey,String channel,XcardPaymentParser.Payment payment,long eventTime,String text,String lang){
   this.eventId=eventId;this.alertKey=alertKey;this.contentKey=contentKey;this.channel=channel;this.payment=payment;this.eventTime=eventTime;this.text=text;this.lang=lang;
  }
 }

 private static final class CandidateMessage {
  final String title, body;
  final long eventTime;
  final boolean hasExplicitTime;
  CandidateMessage(String title,String body,long eventTime,boolean hasExplicitTime){
   this.title=title==null?"":title;
   this.body=body==null?"":body;
   this.eventTime=eventTime;
   this.hasExplicitTime=hasExplicitTime;
  }
 }

 @Override public void onCreate(){
  super.onCreate();
  SharedPreferences prefs=getSharedPreferences("xcard_native_alerts",MODE_PRIVATE);
  if(prefs.getLong("alert_baseline_at",0L)<=0L){
   prefs.edit().putLong("alert_baseline_at",System.currentTimeMillis()).apply();
  }
  audioManager=(AudioManager)getSystemService(Context.AUDIO_SERVICE);
  if(Build.VERSION.SDK_INT>=21){
   speechAttributes=new AudioAttributes.Builder()
    .setUsage(AudioAttributes.USAGE_MEDIA)
    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build();
  }
  initVoice();
  createChannel();
 }

 private void initVoice(){
  SharedPreferences prefs=getSharedPreferences("xcard_native_alerts",MODE_PRIVATE);
  String prefLang=prefs.getString("lang","en-IN");
  Locale initLocale="hi-IN".equalsIgnoreCase(prefLang)?Locale.forLanguageTag("hi-IN"):Locale.forLanguageTag("en-IN");
  voiceInitFailed=false;
  voice=new TextToSpeech(getApplicationContext(),status->{
   voiceReady=status==TextToSpeech.SUCCESS;
   voiceInitFailed=!voiceReady;
   if(voiceReady && voice!=null){
    int lr=voice.setLanguage(initLocale);
    if(lr<0 && !"hi-IN".equalsIgnoreCase(prefLang))voice.setLanguage(Locale.US);
    if(Build.VERSION.SDK_INT>=21 && speechAttributes!=null){
     voice.setAudioAttributes(speechAttributes);
    }
    voice.setOnUtteranceProgressListener(new UtteranceProgressListener(){
     @Override public void onStart(String utteranceId){}
     @Override public void onDone(String utteranceId){
      if(activeUtterances.decrementAndGet()<=0){activeUtterances.set(0);abandonFocus();}
     }
     @Override public void onError(String utteranceId){
      Log.w(TAG,"Background TTS error");
      if(activeUtterances.decrementAndGet()<=0){activeUtterances.set(0);abandonFocus();}
     }
     @Override public void onError(String utteranceId,int errorCode){
      Log.w(TAG,"Background TTS error code="+errorCode);
      if(activeUtterances.decrementAndGet()<=0){activeUtterances.set(0);abandonFocus();}
     }
    });
    flushPendingSpeech();
   }else{
    Log.w(TAG,"TTS init failed with status="+status);
    synchronized(pendingSpeech){pendingSpeech.clear();pendingSpeechKeys.clear();}
   }
  });
 }

 private void requestFocus(){
  if(audioManager==null)return;
  try{
   if(Build.VERSION.SDK_INT>=Build.VERSION_CODES.O && speechAttributes!=null){
    if(focusRequest==null){
     focusRequest=new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
      .setAudioAttributes(speechAttributes)
      .setOnAudioFocusChangeListener(change->{})
      .build();
    }
    audioManager.requestAudioFocus(focusRequest);
   }else{
    audioManager.requestAudioFocus(null,AudioManager.STREAM_MUSIC,AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK);
   }
  }catch(Exception e){Log.w(TAG,"Audio focus request failed: "+e.getClass().getSimpleName());}
 }

 private void abandonFocus(){
  if(audioManager==null)return;
  try{
   if(Build.VERSION.SDK_INT>=Build.VERSION_CODES.O && focusRequest!=null){
    audioManager.abandonAudioFocusRequest(focusRequest);
   }else{
    audioManager.abandonAudioFocus(null);
   }
  }catch(Exception ignored){}
 }

 private void flushPendingSpeech(){
  List<PendingSpeech> items;
  synchronized(pendingSpeech){
   if(pendingSpeech.isEmpty())return;
   items=new ArrayList<>(pendingSpeech);
   pendingSpeech.clear();
   pendingSpeechKeys.clear();
  }
  XcardNotificationStore store=XcardNotificationStore.get(getApplicationContext());
  synchronized(ALERT_DISPATCH_LOCK){
   for(PendingSpeech p:items){
    // Re-check durable ledger (exact + cross-source) so a concurrent alert, JS alert, or reconnect can never double-speak.
    if(p.alertKey!=null && !p.alertKey.isEmpty() && store.getAlertDoneState(p.alertKey)[1])continue;
    if(p.payment!=null && store.findCrossSourceDoneState(p.channel,p.payment,p.eventTime)[1])continue;
    boolean spoke=speakNow(p.eventId,p.text,p.lang);
    if(spoke){
     store.markAlertChannelDone(p.alertKey,p.contentKey,p.eventTime,false,true,p.channel,p.payment);
     store.mergeNativeDoneFlags(p.eventId,false,true);
    }
   }
  }
 }

 private boolean speakNow(String eventId,String spoken,String lang){
  if(!voiceReady||voice==null)return false;
  try{
   Locale locale="hi-IN".equalsIgnoreCase(lang)
     ?Locale.forLanguageTag("hi-IN"):Locale.forLanguageTag("en-IN");
   int langResult=voice.setLanguage(locale);
   if(langResult<0 && !"hi-IN".equalsIgnoreCase(lang))langResult=voice.setLanguage(Locale.US);
   if(langResult<0){
    Log.w(TAG,"Voice data unavailable for "+lang);
    return false;
   }
   if(Build.VERSION.SDK_INT>=21 && speechAttributes!=null){
    voice.setAudioAttributes(speechAttributes);
   }
   requestFocus();
   activeUtterances.incrementAndGet();
   Bundle params=new Bundle();
   params.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME,1.0f);
   int res=voice.speak(spoken,TextToSpeech.QUEUE_ADD,params,"xcard-"+eventId.hashCode());
   if(res!=TextToSpeech.SUCCESS){
    if(activeUtterances.decrementAndGet()<=0){activeUtterances.set(0);abandonFocus();}
    return false;
   }
   return true;
  }catch(Exception e){
   if(activeUtterances.decrementAndGet()<=0){activeUtterances.set(0);abandonFocus();}
   Log.w(TAG,"Background TTS speak failed: "+e.getClass().getSimpleName());
   return false;
  }
 }

 @Override public void onDestroy(){
  voiceReady=false;
  synchronized(pendingSpeech){pendingSpeech.clear();pendingSpeechKeys.clear();}
  activeUtterances.set(0);
  abandonFocus();
  if(voice!=null){voice.stop();voice.shutdown();voice=null;}
  super.onDestroy();
 }

 private List<CandidateMessage> extractCandidates(Bundle b,long postTime,long notifWhen){
  List<CandidateMessage> out=new ArrayList<>();
  CharSequence tc=b.getCharSequence(Notification.EXTRA_TITLE);
  String baseTitle=tc==null?"":tc.toString();
  long defaultTime=XcardAlertGuard.effectiveEventTime(notifWhen,postTime);
  boolean defaultHasTime=notifWhen>0L;

  // 1) Android MessagingStyle: inspect each message with its OWN timestamp so old messages in a thread never replay.
  Parcelable[] msgParcels=b.getParcelableArray(Notification.EXTRA_MESSAGES);
  if(msgParcels!=null && msgParcels.length>0){
   for(Parcelable p:msgParcels){
    if(!(p instanceof Bundle))continue;
    Bundle mb=(Bundle)p;
    CharSequence mt=mb.getCharSequence("text");
    CharSequence ms=mb.getCharSequence("sender");
    long mTime=mb.getLong("time",0L);
    String body=mt==null?"":mt.toString();
    String title=(ms!=null && ms.length()>0)?ms.toString():baseTitle;
    if(title.length()+body.length()==0)continue;
    long evTime=XcardAlertGuard.effectiveEventTime(mTime>0L?mTime:notifWhen,postTime);
    out.add(new CandidateMessage(title,body,evTime,mTime>0L||defaultHasTime));
   }
   if(!out.isEmpty())return out;
  }

  // 2) InboxStyle: inspect each line individually so an ordinary SMS never concatenates with an older bank SMS line.
  // Also guard against multi-line account summary/statement digests without dropping unrelated genuine SMS lines.
  CharSequence[] lines=b.getCharSequenceArray(Notification.EXTRA_TEXT_LINES);
  if(lines!=null && lines.length>0){
   if(XcardPaymentParser.isSummaryOrInfoHeader(baseTitle)){
    return out;
   }
   StringBuilder wholeInbox=new StringBuilder(baseTitle);
   for(CharSequence line:lines){
    if(line!=null)wholeInbox.append('\n').append(line);
   }
   if(XcardPaymentParser.isDualSummaryMessage(wholeInbox.toString())){
    boolean hasSummaryHeader=false;
    for(CharSequence line:lines){
     if(line!=null && XcardPaymentParser.isSummaryOrInfoHeader(line.toString())){
      hasSummaryHeader=true;break;
     }
    }
    if(hasSummaryHeader)return out;
   }
   for(CharSequence line:lines){
    String lineStr=line==null?"":line.toString().trim();
    if(!lineStr.isEmpty()){
     out.add(new CandidateMessage(baseTitle,lineStr,defaultTime,defaultHasTime));
    }
   }
   if(!out.isEmpty())return out;
  }

  // 3) Standard / BigTextStyle notification.
  CharSequence bc=b.getCharSequence(Notification.EXTRA_TEXT);
  CharSequence big=b.getCharSequence(Notification.EXTRA_BIG_TEXT);
  if(big!=null&&(bc==null||big.length()>bc.length()))bc=big;
  String body=bc==null?"":bc.toString();
  if(baseTitle.length()+body.length()>0){
   out.add(new CandidateMessage(baseTitle,body,defaultTime,defaultHasTime));
  }
  return out;
 }

 @Override public void onNotificationPosted(StatusBarNotification sbn){
  if(sbn==null||sbn.getPackageName()==null)return;
  Notification n=sbn.getNotification();
  if(n==null||n.extras==null)return;
  boolean isGroupSummary=(n.flags&Notification.FLAG_GROUP_SUMMARY)!=0;
  boolean onlyAlertOnce=(n.flags&Notification.FLAG_ONLY_ALERT_ONCE)!=0;
  if(XcardAlertGuard.isIgnoredNotification(sbn.getPackageName(),getPackageName(),isGroupSummary,sbn.isOngoing()))return;

  String pkg=sbn.getPackageName().toLowerCase(Locale.ROOT);
  // Tier 1: Hard-exclude chat, social, browser, and email apps so forwarded messages never create fake transactions.
  if(XcardAlertGuard.isExcludedChatApp(pkg))return;
  boolean knownSource=pkg.contains("nbu.paisa")||pkg.contains("googlepay")||pkg.contains("phonepe")||pkg.contains("one97.paytm")||pkg.contains("paytm")||pkg.contains("bhim")||pkg.contains("amazonpay")||pkg.contains("mobikwik")||pkg.contains("freecharge")||pkg.contains("hdfc")||pkg.contains("sbi")||pkg.contains("icici")||pkg.contains("axis")||pkg.contains("kotak")||pkg.contains("pnb")||pkg.contains("unionbank")||pkg.contains("canarabank")||pkg.contains("bankofbaroda")||pkg.contains("bankofindia")||pkg.contains("boi")||pkg.contains("ippb")||pkg.contains("indiapost")||pkg.contains("india.post")||pkg.contains("idfc")||pkg.contains("indusind")||pkg.contains("federal")||pkg.contains("idbi")||pkg.contains("bandhan")||pkg.contains("yesbank")||pkg.contains("rblbank")||pkg.contains("aubank")||pkg.contains("indianbank")||pkg.contains("centralbank")||pkg.contains("ucobank")||pkg.contains("iob")||pkg.contains("dbs")||pkg.contains("hsbc")||pkg.contains("standardchartered")||pkg.contains("equitas")||pkg.contains("ujjivan")||pkg.contains("kvb")||pkg.contains("southindianbank")||pkg.contains("karnataka")||pkg.contains("tmb")||pkg.contains("jkbank")||pkg.contains("mahabank")||pkg.contains("airtel")||pkg.contains("slice")||pkg.contains("jupiter")||pkg.contains("fi.money")||pkg.contains("cred")||pkg.contains("navi")||pkg.contains("super.money")||pkg.contains(".bank")||pkg.contains(".banking")||pkg.contains(".fin")||pkg.contains(".upi")||pkg.contains(".pay")||pkg.contains(".wallet")||pkg.contains(".sms")||pkg.contains("messaging")||pkg.contains("android.mms")||pkg.contains("miui.mms");

  Bundle b=n.extras;
  long postTime=sbn.getPostTime();
  long notifWhen=n.when;
  String key=sbn.getKey()==null?"":sbn.getKey();
  List<CandidateMessage> candidates=extractCandidates(b,postTime,notifWhen);
  if(candidates.isEmpty())return;

  XcardNotificationStore store=XcardNotificationStore.get(getApplicationContext());
  boolean signaled=false;
  for(CandidateMessage cand:candidates){
   String title=cand.title;
   String body=cand.body;
   String combined=title+" "+body;
   XcardPaymentParser.Payment payment=XcardPaymentParser.parse(title,body,sbn.getPackageName());

   // Tier 2/3: Unknown/abbreviated app packages are accepted ONLY with strong structured bank transaction evidence.
   if(!knownSource&&!XcardAlertGuard.isSmsHeader(title)){
    boolean hasStrongEvidence=payment!=null&&(!payment.accountHint.isEmpty()||!payment.reference.isEmpty()||!payment.bankName.isEmpty());
    if(!hasStrongEvidence)continue;
   }

   // Ordinary SMS/messages without any payment hint, or rejected summary/status/info messages, must NEVER trigger queue inserts, JS scans, or alerts.
   if(payment==null && (XcardPaymentParser.isNonTransaction(combined) || !PAYMENT_HINT_PATTERN.matcher(combined).find()))continue;

   try{
    long effectiveTime=cand.eventTime>0L?cand.eventTime:postTime;
    String alertKey=payment!=null
     ?XcardAlertGuard.computeAlertKey(payment,sbn.getPackageName(),key,title,body,effectiveTime)
     :eventId(sbn.getPackageName(),key,effectiveTime,title,body);
    String contentKey=payment!=null
     ?XcardAlertGuard.computeContentKey(payment,sbn.getPackageName(),key,body)
     :"";

    // Skip already-alerted payment re-posts immediately before inserting into the queue.
    if(payment!=null){
     boolean[] prior=store.getAlertDoneState(alertKey);
     boolean isExactDone=prior[0]||prior[1];
     boolean isRepost=!isExactDone && store.isContentRepost(contentKey,effectiveTime,cand.hasExplicitTime,onlyAlertOnce);
     if(isExactDone||isRepost)continue;
    }

    String queueEventId=payment!=null?"p:"+XcardAlertGuard.sha256(alertKey):alertKey;
    JSONObject item=new JSONObject();
    item.put("packageName",sbn.getPackageName());
    item.put("title",title);
    item.put("text",body);
    item.put("postTime",effectiveTime);
    item.put("notificationKey",key);
    item.put("eventId",queueEventId);
    item.put("alertKey",alertKey);
    item.put("eventTime",effectiveTime);
    item.put("hasExplicitTime",cand.hasExplicitTime);

    boolean inserted=store.insert(item);
    if(inserted){
     if(payment!=null){
      JSONObject alert=nativeBackgroundAlert(queueEventId,alertKey,contentKey,payment,title,body,sbn.getPackageName(),effectiveTime,cand.hasExplicitTime,onlyAlertOnce,n);
      store.mergeNativeDoneFlags(
       queueEventId,
       alert.optBoolean("nativeNotificationDone",false),
       alert.optBoolean("nativeVoiceDone",false)
      );
     }
     signaled=true;
    }
   }catch(Exception e){
    // Never log raw notification text or secrets.
    Log.w(TAG,"Failed to queue notification from "+sbn.getPackageName()+": "+e.getClass().getSimpleName());
   }
  }
  if(signaled)XcardNotificationReaderPlugin.signal();
 }

 private void createChannel(){
  if(Build.VERSION.SDK_INT>=26){
   NotificationManager nm=getSystemService(NotificationManager.class);
   if(nm==null)return;
   NotificationChannel ch=new NotificationChannel(CHANNEL,"XCard background payment alerts",NotificationManager.IMPORTANCE_HIGH);
   ch.setDescription("Alerts with sound when a payment notification arrives while the app is in the background.");
   ch.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
   ch.enableVibration(true);
   ch.enableLights(true);
   Uri soundUri=RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
   AudioAttributes notifAttrs=new AudioAttributes.Builder()
    .setUsage(AudioAttributes.USAGE_NOTIFICATION)
    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
    .build();
   ch.setSound(soundUri,notifAttrs);
   nm.createNotificationChannel(ch);

   NotificationChannel silent=new NotificationChannel(SILENT_CHANNEL,"XCard silent payment alerts",NotificationManager.IMPORTANCE_HIGH);
   silent.setDescription("Silent lock-screen payment alerts when sound is turned off.");
   silent.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
   silent.enableVibration(false);
   silent.enableLights(true);
   silent.setSound(null,null);
   nm.createNotificationChannel(silent);
  }
 }

 private int smallIconRes(){
  int id=getResources().getIdentifier("ic_stat_xcard","drawable",getPackageName());
  return id!=0?id:getApplicationInfo().icon;
 }

 private Bitmap loadSourceAppIcon(Notification sourceNotif,String packageName){
  try{
   // 1) Prefer the original notification's large icon if it provided a bank/UPI logo.
   if(sourceNotif!=null && Build.VERSION.SDK_INT>=Build.VERSION_CODES.M){
    Icon icon=sourceNotif.getLargeIcon();
    if(icon!=null){
     Drawable d=icon.loadDrawable(this);
     Bitmap b=drawableToBitmap(d);
     if(b!=null)return b;
    }
   }
   // 2) Fall back to the posting bank/UPI app's real launcher icon.
   if(packageName!=null && !packageName.isEmpty()){
    Drawable appIcon=getPackageManager().getApplicationIcon(packageName);
    return drawableToBitmap(appIcon);
   }
  }catch(Exception e){
   Log.w(TAG,"Source app icon unavailable for "+packageName);
  }
  return null;
 }

 private static Bitmap drawableToBitmap(Drawable d){
  if(d==null)return null;
  if(d instanceof BitmapDrawable){
   Bitmap bmp=((BitmapDrawable)d).getBitmap();
   if(bmp!=null)return bmp;
  }
  int w=d.getIntrinsicWidth()>0?Math.min(d.getIntrinsicWidth(),192):128;
  int h=d.getIntrinsicHeight()>0?Math.min(d.getIntrinsicHeight(),192):128;
  Bitmap out=Bitmap.createBitmap(w,h,Bitmap.Config.ARGB_8888);
  Canvas canvas=new Canvas(out);
  d.setBounds(0,0,canvas.getWidth(),canvas.getHeight());
  d.draw(canvas);
  return out;
 }

 private JSONObject nativeBackgroundAlert(String eventId,String alertKey,String contentKey,XcardPaymentParser.Payment payment,String titleText,String bodyText,String packageName,long effectiveTime,boolean hasExplicitTime,boolean onlyAlertOnce,Notification sourceNotif){
    JSONObject result=new JSONObject();
    boolean notificationDone=false;
    boolean voiceDone=false;
    try{
      SharedPreferences prefs=getSharedPreferences("xcard_native_alerts",MODE_PRIVATE);
      long baselineAt=prefs.getLong("alert_baseline_at",0L);
      long now=System.currentTimeMillis();
      // Never play native alerts for historical/replayed notifications posted before baseline or older than 15 min.
      if(XcardAlertGuard.isStaleOrPreBaseline(effectiveTime,baselineAt,now,MAX_ALERT_AGE_MS)){
        result.put("nativeNotificationDone",true);
        result.put("nativeVoiceDone",true);
        return result;
      }
      if(payment==null){
        result.put("nativeNotificationDone",false);
        result.put("nativeVoiceDone",false);
        return result;
      }
      XcardNotificationStore store=XcardNotificationStore.get(getApplicationContext());
      String channel=XcardAlertGuard.channelOfPackage(packageName);
      boolean lock=prefs.getBoolean("lockScreen",true);
      boolean speak=prefs.getBoolean("voice",true);
      String lang=prefs.getString("lang","en-IN");
      boolean incoming="income".equals(payment.direction);
      boolean directionSoundEnabled=prefs.getBoolean(incoming?"creditSound":"debitSound",true);
      boolean voiceAllowed=speak && directionSoundEnabled;

      synchronized(ALERT_DISPATCH_LOCK){
        boolean[] prior=store.getAlertDoneState(alertKey);
        notificationDone=prior[0];
        voiceDone=prior[1];
        if(!notificationDone && !voiceDone && store.isContentRepost(contentKey,effectiveTime,hasExplicitTime,onlyAlertOnce)){
          result.put("nativeNotificationDone",true);
          result.put("nativeVoiceDone",true);
          return result;
        }
        // Cross-source deduplication (App notification <-> SMS): never post a second notification/sound/voice
        // for the same canonical payment detected through a different source within the fusion window.
        boolean[] cross=store.findCrossSourceDoneState(channel,payment,effectiveTime);
        if(cross[0]||cross[1]){
          if(cross[0])notificationDone=true;
          if(cross[1])voiceDone=true;
          store.markAlertChannelDone(alertKey,contentKey,effectiveTime,notificationDone,voiceDone,channel,payment);
          if(notificationDone && (voiceDone || !voiceAllowed)){
            result.put("nativeNotificationDone",notificationDone);
            result.put("nativeVoiceDone",voiceDone);
            return result;
          }
        }

        String amountDisplay=String.format(Locale.US,"%.2f",payment.amount);
        String amountSpoken=(payment.amount==Math.rint(payment.amount))
          ?String.format(Locale.US,"%.0f",payment.amount)
          :amountDisplay;
        String title=!payment.party.isEmpty()
          ?("₹"+amountDisplay+(incoming?" received from ":" sent to ")+payment.party)
          :("₹"+amountDisplay+(incoming?" CREDITED":" DEBITED"));
        String summaryLabel=!payment.bankName.isEmpty()?payment.bankName:(incoming?"Money Received":"Money Sent");
        String sanitizedOriginal=XcardPaymentParser.sanitizeMessage(bodyText!=null&&!bodyText.trim().isEmpty()?bodyText:titleText);
        StringBuilder big=new StringBuilder();
        if(!sanitizedOriginal.isEmpty()){
          big.append(sanitizedOriginal);
        }else{
          big.append(incoming?"Amount credited":"Amount debited");
          if(!payment.accountHint.isEmpty())big.append(incoming?" to XX":" from XX").append(payment.accountHint);
          big.append(".");
        }
        if(!payment.bankName.isEmpty() && !payment.accountHint.isEmpty()){
          big.append("\nBank: ").append(payment.bankName).append(" · XX").append(payment.accountHint);
        }else if(!payment.bankName.isEmpty()){
          big.append("\nBank: ").append(payment.bankName);
        }else if(!payment.accountHint.isEmpty()){
          big.append("\nAccount: XX").append(payment.accountHint);
        }
        if(!payment.sourceLabel.isEmpty())big.append("\nVia ").append(payment.sourceLabel);
        if(!payment.reference.isEmpty() && !sanitizedOriginal.toLowerCase(Locale.ROOT).contains(payment.reference.toLowerCase(Locale.ROOT))){
          big.append("\nRef: ").append(payment.reference);
        }
        String compact=!sanitizedOriginal.isEmpty()?sanitizedOriginal:summaryLabel;

        if(!notificationDone && lock && (Build.VERSION.SDK_INT<33 ||
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)==PackageManager.PERMISSION_GRANTED)){
          NotificationManager nm=(NotificationManager)getSystemService(NOTIFICATION_SERVICE);
          if(nm!=null){
            Intent launch=getPackageManager().getLaunchIntentForPackage(getPackageName());
            PendingIntent pi=null;
            if(launch!=null){
              pi=PendingIntent.getActivity(this,0,launch,
                PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
            }
            Bitmap sourceLogo=loadSourceAppIcon(sourceNotif,packageName);
            String targetChannel=directionSoundEnabled?CHANNEL:SILENT_CHANNEL;
            Notification.Builder builder=Build.VERSION.SDK_INT>=26
              ?new Notification.Builder(this,targetChannel):new Notification.Builder(this);
            builder.setSmallIcon(smallIconRes())
              .setContentTitle(title)
              .setContentText(compact)
              .setSubText(summaryLabel)
              .setColor(0xFF0A0A0D)
              .setWhen(effectiveTime>0L?effectiveTime:now)
              .setShowWhen(true)
              .setStyle(new Notification.BigTextStyle()
                .setBigContentTitle(title)
                .bigText(big.toString())
                .setSummaryText(summaryLabel))
              .setAutoCancel(true).setVisibility(Notification.VISIBILITY_PRIVATE);
            if(sourceLogo!=null){
              builder.setLargeIcon(sourceLogo);
            }
            if(Build.VERSION.SDK_INT<26 && directionSoundEnabled){
              builder.setDefaults(Notification.DEFAULT_SOUND|Notification.DEFAULT_VIBRATE);
            }
            if(pi!=null)builder.setContentIntent(pi);
            nm.notify(alertKey.hashCode(),builder.build());
            notificationDone=true;
            store.markAlertChannelDone(alertKey,contentKey,effectiveTime,true,false,channel,payment);
          }
        }

        if(!voiceDone && voiceAllowed){
          String spoken="hi-IN".equalsIgnoreCase(lang)
            ?("आपके खाते "+(incoming?"में ":"से ")+amountSpoken+" रुपये "+(incoming?"जमा हुए हैं।":"कटे हैं।"))
            :((incoming?"Payment received. ":"Payment sent. ")+amountSpoken+" rupees "+(incoming?"credited to your account.":"debited from your account."));
          if(voiceReady && voice!=null){
            voiceDone=speakNow(eventId,spoken,lang);
            if(voiceDone){
              store.markAlertChannelDone(alertKey,contentKey,effectiveTime,false,true,channel,payment);
            }
          }else{
            // Queue utterance if TTS is still binding on a cold service start; mark nativeVoiceDone only once spoken.
            synchronized(pendingSpeech){
              boolean crossQueued=false;
              long minor=Math.round(payment.amount*100.0);
              for(PendingSpeech ps:pendingSpeech){
                if(ps.payment!=null && XcardAlertGuard.isCrossSourceMatch(
                  ps.channel,ps.payment.direction,Math.round(ps.payment.amount*100.0),ps.payment.bankName,ps.payment.accountHint,ps.payment.party,ps.payment.reference,ps.eventTime,
                  channel,payment.direction,minor,payment.bankName,payment.accountHint,payment.party,payment.reference,effectiveTime)){
                  crossQueued=true;break;
                }
              }
              if(!crossQueued && pendingSpeech.size()<MAX_PENDING_SPEECH && !pendingSpeechKeys.contains(alertKey)){
                pendingSpeechKeys.add(alertKey);
                pendingSpeech.add(new PendingSpeech(eventId,alertKey,contentKey,channel,payment,effectiveTime,spoken,lang));
              }
            }
            if(voiceInitFailed)initVoice();
          }
        }
      }
    }catch(Exception e){
      Log.w(TAG,"Native background alert failed: "+e.getClass().getSimpleName());
    }
    try{
      result.put("nativeNotificationDone",notificationDone);
      result.put("nativeVoiceDone",voiceDone);
    }catch(Exception ignored){}
    return result;
  }

  private static String eventId(String pkg,String key,long time,String title,String body){
   return "n:"+XcardAlertGuard.sha256(pkg+"\n"+key+"\n"+time+"\n"+XcardAlertGuard.normalize(title)+"\n"+XcardAlertGuard.normalize(body));
  }
}
