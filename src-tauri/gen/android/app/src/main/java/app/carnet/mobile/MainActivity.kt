package app.carnet.mobile

import android.os.Bundle
import android.view.View
import android.webkit.WebView
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat

class MainActivity : TauriActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    laisserLaPlaceDuSysteme(findViewById(android.R.id.content))
  }

  /** Retour : la page ferme ce qui est ouvert (`src/lib/retour.ts`). Sinon Carnet passe derrière, sans s'arrêter. */
  override val handleBackNavigation: Boolean = false

  override fun onWebViewCreate(webView: WebView) {
    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() {
        webView.evaluateJavascript("window.carnetRetour?.() ?? false") { traite ->
          if (traite != "true") moveTaskToBack(true)
        }
      }
    })
  }

  /** La page s'arrête aux barres du système et au clavier : rien ne passe dessous. */
  private fun laisserLaPlaceDuSysteme(contenu: View) {
    val occupe = WindowInsetsCompat.Type.systemBars() or
      WindowInsetsCompat.Type.displayCutout() or
      WindowInsetsCompat.Type.ime()
    ViewCompat.setOnApplyWindowInsetsListener(contenu) { vue, marges ->
      val bords = marges.getInsets(occupe)
      vue.setPadding(bords.left, bords.top, bords.right, bords.bottom)
      WindowInsetsCompat.CONSUMED
    }
  }
}
