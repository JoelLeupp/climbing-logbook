package io.github.joelleupp.climbinglogbook;

import android.os.Bundle;
import android.os.Environment;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import java.io.File;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        if (savedInstanceState == null) deleteCameraFiles();
    }

    /** Capacitor never deletes the full-size files the camera wrote. The logbook keeps its own smaller copy. */
    private void deleteCameraFiles() {
        File folder = getExternalFilesDir(Environment.DIRECTORY_PICTURES);
        File[] files = folder == null ? null : folder.listFiles();
        if (files == null) return;
        for (File file : files) file.delete();
    }
}
