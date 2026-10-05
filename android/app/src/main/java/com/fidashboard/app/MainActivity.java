package com.fidashboard.app;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Transparent system bars; SystemBars (insetsHandling) pads or passes insets through.
        EdgeToEdge.enable(this);
    }
}
