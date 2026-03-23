(function () {
  const orderIdEl = document.getElementById("success-order-id");
  const paymentMethodEl = document.getElementById("success-payment-method");
  const paymentHelpEl = document.getElementById("success-payment-help");
  const whatsappBtn = document.getElementById("whatsapp-order-btn");

  const PAYMENT_COPY = {
    TRANSFERENCIA: {
      label: "Transferencia bancaria",
      tone: "is-transfer",
      body: [
        "Tu pedido quedó registrado con pago por transferencia.",
        "Nuestro equipo confirmará contigo los datos necesarios y el estado del abono."
      ]
    },
    EFECTIVO: {
      label: "Pago en efectivo",
      tone: "is-cash",
      body: [
        "Tu pedido quedó registrado con pago en efectivo.",
        "La entrega y la modalidad de pago serán coordinadas directamente contigo."
      ]
    },
    YAPE: {
      label: "Yape",
      tone: "is-yape",
      body: [
        "Tu pedido quedó registrado con pago por Yape.",
        "Recuerda enviar tu comprobante al número coordinado con la tienda."
      ]
    },
    PLIN: {
      label: "Plin",
      tone: "is-plin",
      body: [
        "Tu pedido quedó registrado con pago por Plin.",
        "Recuerda enviar tu comprobante al número coordinado con la tienda."
      ]
    },
    TARJETA: {
      label: "Tarjeta",
      tone: "is-card",
      body: [
        "Tu pedido quedó registrado con pago con tarjeta.",
        "El equipo se comunicará contigo para indicarte cómo completar el proceso."
      ]
    },
    OTRO: {
      label: "Otro",
      tone: "is-other",
      body: [
        "Tu pedido quedó registrado correctamente.",
        "El equipo confirmará contigo el método de pago elegido."
      ]
    }
  };

  const WHATSAPP_NUMBER = "519XXXXXXXX"; // REEMPLAZA por el número real del negocio

  function getOrderId() {
    const params = new URLSearchParams(window.location.search);
    return params.get("orderId") || "—";
  }

  function getPaymentMethod() {
    const value = String(localStorage.getItem("last_payment_method") || "TRANSFERENCIA").toUpperCase();
    return PAYMENT_COPY[value] ? value : "TRANSFERENCIA";
  }

  function getLastOrderPayload() {
    try {
      const raw = localStorage.getItem("last_order_payload");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function money(value) {
    return `S/ ${Number(value || 0).toFixed(2)}`;
  }

  function buildWhatsAppMessage(payload) {
    if (!payload) return "";

    const paymentLabel = PAYMENT_COPY[payload.paymentMethod]?.label || payload.paymentMethod || "No especificado";

    let total = 0;

    let lines = [
      "Hola, envío mi pedido registrado en la tienda:",
      "",
      `Pedido N°: ${payload.orderId || "—"}`,
      `Cliente: ${payload.customer?.name || "—"}`,
      `Correo: ${payload.customer?.email || "—"}`,
      `Teléfono: ${payload.customer?.phone || "—"}`,
      `Dirección: ${payload.customer?.address || "—"}`,
      `Método de pago: ${paymentLabel}`,
      ""
    ];

    if (Array.isArray(payload.items) && payload.items.length) {
      lines.push("Detalle del pedido:");

      payload.items.forEach((item, index) => {
        const quantity = Number(item.quantity || 0);
        const price = Number(item.price || 0);
        const subtotal = quantity * price;
        total += subtotal;

        lines.push(
          `${index + 1}. ${item.name || "Producto"}`,
          `   Color: ${item.color || "—"} | Talla: ${item.size || "—"}`,
          `   Cantidad: ${quantity}`,
          `   Precio: ${money(price)}`,
          `   Subtotal: ${money(subtotal)}`,
          ""
        );
      });
    }

    lines.push(`Total estimado: ${money(total)}`);

    if (payload.notes) {
      lines.push("", `Notas: ${payload.notes}`);
    }

    lines.push("", "Quedo atento(a) a la confirmación. Gracias.");

    return encodeURIComponent(lines.join("\n"));
  }

  function openWhatsApp() {
    const payload = getLastOrderPayload();

    if (!payload) {
      alert("No se encontró la información del pedido para enviar por WhatsApp.");
      return;
    }

    const message = buildWhatsAppMessage(payload);
    const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${message}`;
    window.open(url, "_blank", "noopener");
  }

  function render() {
    const orderId = getOrderId();
    const paymentMethod = getPaymentMethod();
    const info = PAYMENT_COPY[paymentMethod];

    if (orderIdEl) {
      orderIdEl.textContent = orderId;
    }

    if (paymentMethodEl) {
      paymentMethodEl.textContent = info.label;
    }

    if (paymentHelpEl) {
      paymentHelpEl.className = `payment-help-card ${info.tone}`.trim();
      paymentHelpEl.innerHTML = `
                <div class="payment-help-head">
                    <strong>${info.label}</strong>
                </div>
                <ul class="payment-help-list">
                    ${info.body.map((item) => `<li>${item}</li>`).join("")}
                </ul>
            `;
    }

    if (whatsappBtn) {
      whatsappBtn.addEventListener("click", openWhatsApp);
    }

    localStorage.removeItem("last_payment_method");
  }

  render();
})();