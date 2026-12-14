package com.cashflow.smartfinance;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Receives explicit Android PackageInstaller session commit callbacks (direct flavor only).
 * Prompts the system installer dialog when STATUS_PENDING_USER_ACTION is returned.
 */
public class SelfUpdateInstallReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) {
            return;
        }
        SelfUpdaterManager.handleInstallStatusIntent(context, intent);
    }
}
