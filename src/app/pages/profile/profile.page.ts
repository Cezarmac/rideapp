import { CommonModule } from '@angular/common';
import { Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonIcon, IonContent } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { chevronDown, chevronUp, pencil, cloudUploadOutline, trashOutline } from 'ionicons/icons';
import { StripeCardElement } from '@stripe/stripe-js';
import { CardsService, Card } from '../../core/cards.service';
import { StripeService } from '../../core/stripe.service';
import { DriverService } from '../../core/driver.service';
import { BankAccount, DriverStatus, UserService } from '../../core/user.service';
import { GOOGLE_MAPS_API_KEY } from '../../config/maps.config';
import { loadGoogleMaps } from '../../core/google-maps-loader';

type Section = 'driver' | 'vehicle' | 'personal' | 'payment' | 'bank';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, FormsModule, IonIcon, IonContent],
  templateUrl: './profile.page.html',
  styleUrls: ['./profile.page.scss']
})
export class ProfilePage implements OnInit, OnDestroy {
  expanded: Section = 'driver';

  // Driver's Information (carregado da API; enviar deixa o cadastro pendente)
  driverLicense = '';
  expirationDate = '';
  issueDate = '';
  driverDescription = '';
  homeAddress = '';
  licensePictureFile: string | null = null;
  uploadingPicture = false;
  driverStatus: DriverStatus | null = null;
  driverSaving = false;
  driverMessage = '';
  driverError = '';

  // Vehicle's Information (enviado junto com o cadastro de motorista)
  vehicleModel = '';
  vehicleBrand = '';
  vehicleYear = '';
  vehicleMiles = '';
  vehicleColor = '';

  // Foto de perfil (nome do arquivo no servidor)
  pictureFile: string | null = null;
  uploadingAvatar = false;
  avatarError = '';

  // Personal Data (carregado da API)
  fullName = '';
  email = '';
  phone = '';
  currentPassword = '';
  newPassword = '';
  personalSaving = false;
  personalMessage = '';
  personalError = '';

  // Bank Account Data (carregado da API; o número da conta volta mascarado)
  accountNumber = '';
  routingNumber = '';
  accountNumberLast4: string | null = null;
  bankLoaded = false;
  bankLoading = false;
  bankSaving = false;
  bankMessage = '';
  bankError = '';

  // Payment Information (cards)
  cards: Card[] = [];
  cardsLoading = false;
  cardsError = '';

  showAddCardForm = false;
  newCardHolderName = '';
  addingCard = false;
  addCardError = '';
  cardElementReady = false;

  // Campo seguro do Stripe (iframe): o número do cartão é digitado ali e vai
  // direto para o Stripe — o app e o nosso servidor nunca têm acesso a ele.
  private cardElement: StripeCardElement | null = null;

  /**
   * O container do campo do Stripe só existe quando o formulário está aberto
   * (*ngIf). Quando ele aparece, montamos o campo; quando some, destruímos.
   */
  @ViewChild('cardElementHost')
  set cardElementHost(ref: ElementRef<HTMLDivElement> | undefined) {
    this.destroyCardElement();
    if (ref) {
      void this.mountCardElement(ref.nativeElement);
    }
  }

  constructor(
    private cardsService: CardsService,
    private stripeService: StripeService,
    private driverService: DriverService,
    private userService: UserService
  ) {
    addIcons({ chevronDown, chevronUp, pencil, cloudUploadOutline, trashOutline });
  }

  ngOnInit() {
    this.loadCards();
    this.loadDriverInfo();
    this.loadPersonalData();
  }

  ngOnDestroy() {
    this.destroyCardElement();
  }

  toggle(section: Section) {
    this.expanded = section;

    if (section === 'payment' && this.cards.length === 0 && !this.cardsLoading) {
      this.loadCards();
    }

    if (section === 'bank' && !this.bankLoaded && !this.bankLoading) {
      void this.loadBankAccount();
    }
  }

  isOpen(section: Section) {
    return this.expanded === section;
  }

  async loadDriverInfo() {
    try {
      const driver = await this.driverService.get();
      if (driver) {
        this.driverLicense = driver.licenseNumber ?? '';
        this.expirationDate = driver.licenseExpirationDate ?? '';
        this.issueDate = driver.licenseIssueDate ?? '';
        this.driverDescription = driver.licenseDescription ?? '';
        this.homeAddress = driver.homeAddress ?? '';
        this.licensePictureFile = driver.licensePictureUrl ?? null;
        this.vehicleModel = driver.vehicleModel ?? '';
        this.vehicleBrand = driver.vehicleBrand ?? '';
        this.vehicleYear = driver.vehicleYear ?? '';
        this.vehicleMiles = driver.vehicleMiles !== null && driver.vehicleMiles !== undefined ? String(driver.vehicleMiles) : '';
        this.vehicleColor = driver.vehicleColor ?? '';
        this.driverStatus = driver.status ?? null;
      }
    } catch (err) {
      this.driverError = err instanceof Error ? err.message : 'Unable to load your driver information.';
    }
  }

  get licensePicturePreview(): string | null {
    return this.licensePictureFile ? this.driverService.licensePictureUrl(this.licensePictureFile) : null;
  }

  get driverStatusLabel(): string {
    switch (this.driverStatus) {
      case 'approved':
        return 'Approved';
      case 'rejected':
        return 'Rejected';
      case 'pending':
        return 'Under review';
      default:
        return 'Not submitted';
    }
  }

  /** Lê a foto escolhida e envia para o servidor, que devolve o nome do arquivo. */
  async onLicensePictureSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) {
      return;
    }

    this.driverMessage = '';
    this.driverError = '';
    this.uploadingPicture = true;
    try {
      const dataUrl = await this.readFileAsDataUrl(file);
      this.licensePictureFile = await this.driverService.uploadLicensePicture(dataUrl);
      this.driverMessage = 'License picture uploaded.';
    } catch (err) {
      this.driverError = err instanceof Error ? err.message : 'Unable to upload the picture.';
    } finally {
      this.uploadingPicture = false;
      input.value = ''; // permite escolher o mesmo arquivo de novo
    }
  }

  private readFileAsDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Unable to read the selected file.'));
      reader.readAsDataURL(file);
    });
  }

  /**
   * Envia o cadastro de motorista (dados da driver license + veículo + endereço).
   * Os dois botões UPDATE (Driver's e Vehicle's Information) chamam este
   * método, porque o cadastro é analisado como um conjunto só.
   * O endereço de casa é convertido em coordenadas (Google Geocoding): é a
   * partir dele que o servidor encontra as corridas num raio de 100 km.
   */
  async updateDriverInfo() {
    this.driverMessage = '';
    this.driverError = '';

    const missing: string[] = [];
    if (!this.driverLicense.trim()) missing.push('driver license number');
    if (!this.expirationDate) missing.push('license expiration date');
    if (!this.licensePictureFile) missing.push('license picture');
    if (!this.vehicleModel.trim()) missing.push('vehicle model');
    if (!this.vehicleBrand.trim()) missing.push('vehicle brand');
    if (!this.vehicleYear.trim()) missing.push('vehicle year');
    if (!this.vehicleColor.trim()) missing.push('vehicle color');
    if (!this.homeAddress.trim()) missing.push('home address');

    if (missing.length > 0) {
      this.driverError = `Please fill in: ${missing.join(', ')}.`;
      return;
    }

    this.driverSaving = true;
    try {
      const home = await this.geocodeAddress(this.homeAddress.trim());
      const miles = Number(this.vehicleMiles);

      const saved = await this.driverService.save({
        licenseNumber: this.driverLicense.trim(),
        licenseExpirationDate: this.expirationDate,
        licenseIssueDate: this.issueDate || null,
        licenseDescription: this.driverDescription.trim() || null,
        licensePictureUrl: this.licensePictureFile,
        vehicleModel: this.vehicleModel.trim(),
        vehicleBrand: this.vehicleBrand.trim(),
        vehicleYear: this.vehicleYear.trim(),
        vehicleMiles: Number.isFinite(miles) && this.vehicleMiles.trim() ? Math.round(miles) : null,
        vehicleColor: this.vehicleColor.trim(),
        homeAddress: home.address,
        homeLat: home.lat,
        homeLng: home.lng
      });

      this.homeAddress = saved?.homeAddress ?? home.address;
      this.driverStatus = saved?.status ?? 'pending';
      this.userService.clearCache();
      this.driverMessage =
        'Application submitted. It is under review — you will be notified once it is approved.';
    } catch (err) {
      this.driverError = err instanceof Error ? err.message : 'Unable to submit your driver application.';
    } finally {
      this.driverSaving = false;
    }
  }

  private async geocodeAddress(address: string): Promise<{ address: string; lat: number; lng: number }> {
    await loadGoogleMaps(GOOGLE_MAPS_API_KEY);
    const geocoder = new google.maps.Geocoder();

    return new Promise((resolve, reject) => {
      geocoder.geocode({ address }, (results, status) => {
        const first = results?.[0];
        if (status === google.maps.GeocoderStatus.OK && first) {
          resolve({
            address: first.formatted_address,
            lat: first.geometry.location.lat(),
            lng: first.geometry.location.lng()
          });
        } else {
          reject(new Error(`Home address not found (status: ${status}). Please check it and try again.`));
        }
      });
    });
  }

  /** O veículo faz parte do mesmo cadastro, então reaproveita o envio. */
  updateVehicleInfo() {
    return this.updateDriverInfo();
  }

  /** Nome e email do usuário logado (o nome também aparece no topo da tela). */
  async loadPersonalData() {
    try {
      const user = await this.userService.me();
      this.fullName = user.name;
      this.email = user.email;
      this.phone = user.phone ?? '';
      this.pictureFile = user.picture ?? null;
    } catch (err) {
      this.personalError = err instanceof Error ? err.message : 'Unable to load your personal data.';
    }
  }

  /** Salva nome, email e, se preenchida, a nova senha. */
  async updatePersonalData() {
    this.personalMessage = '';
    this.personalError = '';

    if (!this.fullName.trim()) {
      this.personalError = 'Please enter your full name.';
      return;
    }

    if (!this.email.trim()) {
      this.personalError = 'Please enter your email.';
      return;
    }

    if (this.newPassword && !this.currentPassword) {
      this.personalError = 'Enter your current password to set a new one.';
      return;
    }

    this.personalSaving = true;
    try {
      const user = await this.userService.updateProfile({
        name: this.fullName.trim(),
        email: this.email.trim(),
        phone: this.phone.trim(),
        currentPassword: this.currentPassword || undefined,
        newPassword: this.newPassword || undefined
      });

      this.fullName = user.name;
      this.email = user.email;
      this.phone = user.phone ?? '';
      this.currentPassword = '';
      this.newPassword = '';
      this.personalMessage = 'Personal data updated.';
    } catch (err) {
      this.personalError = err instanceof Error ? err.message : 'Unable to update your personal data.';
    } finally {
      this.personalSaving = false;
    }
  }

  /** Conta bancária usada para receber o valor das corridas. */
  async loadBankAccount() {
    this.bankLoading = true;
    this.bankError = '';
    try {
      this.applyBankAccount(await this.userService.getBankAccount());
      this.bankLoaded = true;
    } catch (err) {
      this.bankError = err instanceof Error ? err.message : 'Unable to load your bank account.';
    } finally {
      this.bankLoading = false;
    }
  }

  private applyBankAccount(bank: BankAccount) {
    this.accountNumberLast4 = bank.accountNumberLast4;
    this.routingNumber = bank.routingNumber ?? '';
    // O servidor só devolve os 4 últimos dígitos, então o campo da conta
    // começa vazio: ele só é enviado quando a pessoa digita o número inteiro.
    this.accountNumber = '';
  }

  get accountNumberPlaceholder(): string {
    return this.accountNumberLast4 ? `Account number (ending in ${this.accountNumberLast4})` : 'Account number';
  }

  async updateBankAccount() {
    this.bankMessage = '';
    this.bankError = '';

    const account = this.accountNumber.replace(/\D/g, '');
    const routing = this.routingNumber.replace(/\D/g, '');

    // Nada digitado e nada salvo: não há o que fazer.
    if (!account && !routing && !this.accountNumberLast4) {
      this.bankError = 'Enter your account and routing numbers.';
      return;
    }

    // Só o routing mudou: o número da conta já salvo é mantido no servidor,
    // por isso pedimos que ela seja digitada de novo (não temos o número inteiro).
    if (!account && this.accountNumberLast4) {
      this.bankError = 'Enter your full account number to save any change.';
      return;
    }

    this.bankSaving = true;
    try {
      this.applyBankAccount(await this.userService.updateBankAccount(account, routing));
      this.bankLoaded = true;
      this.bankMessage = account || routing ? 'Bank account updated.' : 'Bank account removed.';
    } catch (err) {
      this.bankError = err instanceof Error ? err.message : 'Unable to update your bank account.';
    } finally {
      this.bankSaving = false;
    }
  }

  get avatarPreview(): string | null {
    return this.pictureFile ? this.userService.pictureUrl(this.pictureFile) : null;
  }

  /** Lê a foto escolhida e envia para o servidor, que já a liga ao usuário. */
  async onAvatarSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) {
      return;
    }

    this.avatarError = '';
    this.uploadingAvatar = true;
    try {
      const dataUrl = await this.readFileAsDataUrl(file);
      const user = await this.userService.uploadPicture(dataUrl);
      this.pictureFile = user.picture ?? null;
    } catch (err) {
      this.avatarError = err instanceof Error ? err.message : 'Unable to upload your photo.';
    } finally {
      this.uploadingAvatar = false;
      input.value = ''; // permite escolher o mesmo arquivo de novo
    }
  }

  async loadCards() {
    this.cardsLoading = true;
    this.cardsError = '';
    try {
      this.cards = await this.cardsService.list();
    } catch (err) {
      this.cardsError = err instanceof Error ? err.message : 'Unable to load your cards.';
    } finally {
      this.cardsLoading = false;
    }
  }

  toggleAddCardForm() {
    this.showAddCardForm = !this.showAddCardForm;
    this.addCardError = '';
    if (!this.showAddCardForm) {
      this.newCardHolderName = '';
    }
  }

  private async mountCardElement(host: HTMLDivElement) {
    try {
      const stripe = await this.stripeService.getStripe();

      // O formulário pode ter sido fechado enquanto o Stripe carregava.
      if (!host.isConnected || this.cardElement) {
        return;
      }

      const elements = stripe.elements();
      this.cardElement = elements.create('card', {
        hidePostalCode: true,
        style: {
          base: {
            fontSize: '15px',
            color: '#1c1c1e',
            '::placeholder': { color: '#9a9aa2' }
          },
          invalid: { color: '#b3261e' }
        }
      });
      this.cardElement.on('change', (event) => {
        this.addCardError = event.error ? event.error.message : '';
      });
      this.cardElement.mount(host);
      this.cardElementReady = true;
    } catch (err) {
      this.addCardError = err instanceof Error ? err.message : 'Unable to load the card form.';
    }
  }

  private destroyCardElement() {
    if (this.cardElement) {
      this.cardElement.destroy();
      this.cardElement = null;
    }
    this.cardElementReady = false;
  }

  async addCard() {
    this.addCardError = '';

    if (!this.cardElement) {
      this.addCardError = 'The card form is still loading. Please wait a moment.';
      return;
    }

    this.addingCard = true;
    try {
      const stripe = await this.stripeService.getStripe();
      const clientSecret = await this.cardsService.createSetupIntent();

      const result = await stripe.confirmCardSetup(clientSecret, {
        payment_method: {
          card: this.cardElement,
          billing_details: { name: this.newCardHolderName.trim() || undefined }
        }
      });

      if (result.error) {
        this.addCardError = result.error.message ?? 'Unable to save this card.';
        return;
      }

      this.newCardHolderName = '';
      this.showAddCardForm = false;
      await this.loadCards();
    } catch (err) {
      this.addCardError = err instanceof Error ? err.message : 'Unable to save this card.';
    } finally {
      this.addingCard = false;
    }
  }

  async removeCard(card: Card) {
    try {
      await this.cardsService.remove(card.id);
      this.cards = this.cards.filter((c) => c.id !== card.id);
    } catch (err) {
      this.cardsError = err instanceof Error ? err.message : 'Unable to remove this card.';
    }
  }
}